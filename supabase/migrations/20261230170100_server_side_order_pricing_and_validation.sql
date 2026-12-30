-- ============================================================================
-- Migration 02: Server-Side Order Pricing, Input Validation & Integrity
-- Replaces client-trusted totals with authoritative database pricing.
-- ============================================================================

-- 1. Defensive table constraints (added NOT VALID first so legacy rows never fail migration)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_non_negative_amounts_chk'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_non_negative_amounts_chk
      CHECK (subtotal >= 0 AND delivery_fee >= 0 AND total >= 0) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_valid_status_chk'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_valid_status_chk
      CHECK (status IN ('pending', 'accepted', 'preparing', 'ready', 'completed', 'rejected')) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_valid_type_chk'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_valid_type_chk
      CHECK (order_type IN ('dine_in', 'delivery', 'takeaway')) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'menu_items_non_negative_price_chk'
  ) THEN
    ALTER TABLE public.menu_items
      ADD CONSTRAINT menu_items_non_negative_price_chk
      CHECK (price >= 0) NOT VALID;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'store_settings_non_negative_fee_chk'
  ) THEN
    ALTER TABLE public.store_settings
      ADD CONSTRAINT store_settings_non_negative_fee_chk
      CHECK (delivery_fee >= 0) NOT VALID;
  END IF;
END $$;

-- 2. Trigger function to validate order integrity and prevent malformed payloads
CREATE OR REPLACE FUNCTION public.enforce_order_integrity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.order_type NOT IN ('dine_in', 'delivery', 'takeaway') THEN
    RAISE EXCEPTION 'Invalid order_type';
  END IF;

  IF NEW.status NOT IN ('pending', 'accepted', 'preparing', 'ready', 'completed', 'rejected') THEN
    RAISE EXCEPTION 'Invalid order status';
  END IF;

  IF NEW.items IS NULL OR jsonb_typeof(NEW.items) <> 'array' OR jsonb_array_length(NEW.items) < 1 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  IF NEW.subtotal IS NULL OR NEW.subtotal < 0 OR NEW.delivery_fee IS NULL OR NEW.delivery_fee < 0 THEN
    RAISE EXCEPTION 'Order amounts must be non-negative';
  END IF;

  -- Enforce exact total invariant
  NEW.total := NEW.subtotal + NEW.delivery_fee;

  -- Bound optional text fields
  IF NEW.table_number IS NOT NULL THEN
    NEW.table_number := left(btrim(regexp_replace(NEW.table_number, '[\x00-\x1F\x7F]', '', 'g')), 20);
  END IF;

  IF NEW.customer_phone IS NOT NULL THEN
    NEW.customer_phone := left(btrim(regexp_replace(NEW.customer_phone, '[\x00-\x1F\x7F]', '', 'g')), 20);
  END IF;

  IF NEW.delivery_address IS NOT NULL THEN
    NEW.delivery_address := left(btrim(regexp_replace(NEW.delivery_address, '[\x00-\x1F\x7F]', '', 'g')), 300);
  END IF;

  IF NEW.rejection_reason IS NOT NULL THEN
    NEW.rejection_reason := left(btrim(regexp_replace(NEW.rejection_reason, '[\x00-\x1F\x7F]', '', 'g')), 200);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_order_integrity ON public.orders;
CREATE TRIGGER trg_enforce_order_integrity
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_order_integrity();

-- 3. Authoritative server-side customer order RPC
-- Ignores any client-sent unit_price, line_total, p_subtotal, p_delivery_fee, or p_total.
-- Computes every price, supplement, delivery fee, and grand total directly from DB tables.
DROP FUNCTION IF EXISTS public.place_customer_order(text, text, text, text, jsonb, numeric, numeric, numeric);

CREATE OR REPLACE FUNCTION public.place_customer_order(
  p_order_type text,
  p_table_number text,
  p_customer_phone text,
  p_delivery_address text,
  p_items jsonb,
  p_subtotal numeric DEFAULT 0,
  p_delivery_fee numeric DEFAULT 0,
  p_total numeric DEFAULT 0
)
RETURNS TABLE (
  order_number text,
  created_at timestamptz,
  subtotal numeric,
  delivery_fee numeric,
  total numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_is_accepting boolean;
  v_store_delivery_fee numeric;
  v_clean_table text;
  v_clean_phone text;
  v_clean_address text;
  v_phone_digits text;
  v_line jsonb;
  v_item_id uuid;
  v_qty integer;
  v_size text;
  v_note text;
  v_db_item record;
  v_unit_price numeric;
  v_size_match jsonb;
  v_sup jsonb;
  v_sup_id uuid;
  v_db_sup record;
  v_sup_sum numeric;
  v_sup_array jsonb;
  v_line_total numeric;
  v_items_snapshot jsonb := '[]'::jsonb;
  v_subtotal numeric := 0;
  v_delivery_fee numeric := 0;
  v_total numeric := 0;
  v_next_seq integer;
  v_order_number text;
  v_created_at timestamptz;
BEGIN
  -- Silence unused parameter warnings while preserving backwards-compatible RPC signature
  PERFORM p_subtotal, p_delivery_fee, p_total;

  -- Check store accepting status & authoritative delivery fee
  SELECT s.is_accepting_orders, COALESCE(s.delivery_fee, 0)
  INTO v_is_accepting, v_store_delivery_fee
  FROM public.store_settings s
  WHERE s.id = 1
  LIMIT 1;

  IF v_is_accepting IS FALSE THEN
    RAISE EXCEPTION 'Store is currently not accepting online orders';
  END IF;

  -- Validate order type
  IF p_order_type NOT IN ('dine_in', 'delivery') THEN
    RAISE EXCEPTION 'Invalid order type';
  END IF;

  -- Validate & sanitize fulfillment details
  v_clean_table := NULLIF(left(btrim(regexp_replace(COALESCE(p_table_number, ''), '[\x00-\x1F\x7F]', '', 'g')), 20), '');
  v_clean_phone := NULLIF(left(btrim(regexp_replace(COALESCE(p_customer_phone, ''), '[\x00-\x1F\x7F]', '', 'g')), 20), '');
  v_clean_address := NULLIF(left(btrim(regexp_replace(COALESCE(p_delivery_address, ''), '[\x00-\x1F\x7F]', '', 'g')), 300), '');

  IF p_order_type = 'delivery' THEN
    v_phone_digits := regexp_replace(COALESCE(v_clean_phone, ''), '\D', '', 'g');
    IF length(v_phone_digits) < 9 OR length(v_phone_digits) > 10 THEN
      RAISE EXCEPTION 'Valid delivery phone number (9-10 digits) is required';
    END IF;
    IF v_clean_address IS NULL OR length(v_clean_address) < 3 THEN
      RAISE EXCEPTION 'Valid delivery address is required';
    END IF;
    v_clean_table := NULL;
    v_delivery_fee := GREATEST(0, COALESCE(v_store_delivery_fee, 0));
  ELSE
    v_clean_phone := NULL;
    v_clean_address := NULL;
    v_delivery_fee := 0;
  END IF;

  -- Validate items payload
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Order items must be a JSON array';
  END IF;

  IF jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 50 THEN
    RAISE EXCEPTION 'Order must contain between 1 and 50 line items';
  END IF;

  -- Compute authoritative prices line by line from menu_items
  FOR v_line IN SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    IF jsonb_typeof(v_line) <> 'object' THEN
      RAISE EXCEPTION 'Invalid order item entry';
    END IF;

    BEGIN
      v_item_id := (v_line ->> 'item_id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Invalid item_id';
    END;

    IF (v_line ->> 'qty') IS NULL OR (v_line ->> 'qty') !~ '^\d+$' THEN
      RAISE EXCEPTION 'Invalid item quantity';
    END IF;
    v_qty := (v_line ->> 'qty')::integer;
    IF v_qty < 1 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Item quantity must be between 1 and 50';
    END IF;

    SELECT id, name_fr, name_ar, price, sizes, is_available, is_supplement
    INTO v_db_item
    FROM public.menu_items
    WHERE id = v_item_id
      AND is_available = true
      AND is_supplement = false;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Requested menu item is unavailable or does not exist';
    END IF;

    v_size := NULLIF(upper(btrim(COALESCE(v_line ->> 'size', ''))), '');

    IF v_db_item.sizes IS NOT NULL
       AND jsonb_typeof(v_db_item.sizes) = 'array'
       AND jsonb_array_length(v_db_item.sizes) > 0 THEN
      IF v_size IS NULL THEN
        SELECT elem INTO v_size_match
        FROM jsonb_array_elements(v_db_item.sizes) elem
        LIMIT 1;
        v_size := v_size_match ->> 'label';
      ELSE
        SELECT elem INTO v_size_match
        FROM jsonb_array_elements(v_db_item.sizes) elem
        WHERE upper(elem ->> 'label') = v_size
        LIMIT 1;
      END IF;

      IF v_size_match IS NULL THEN
        RAISE EXCEPTION 'Invalid size selected for menu item';
      END IF;
      v_unit_price := GREATEST(0, (v_size_match ->> 'price')::numeric);
    ELSE
      v_size := NULL;
      v_unit_price := GREATEST(0, v_db_item.price);
    END IF;

    -- Validate supplements against DB
    v_sup_sum := 0;
    v_sup_array := '[]'::jsonb;

    IF v_line ? 'supplements' AND jsonb_typeof(v_line -> 'supplements') = 'array' THEN
      IF jsonb_array_length(v_line -> 'supplements') > 20 THEN
        RAISE EXCEPTION 'Too many supplements on a single item';
      END IF;

      FOR v_sup IN SELECT value FROM jsonb_array_elements(v_line -> 'supplements')
      LOOP
        BEGIN
          v_sup_id := (v_sup ->> 'id')::uuid;
        EXCEPTION WHEN OTHERS THEN
          RAISE EXCEPTION 'Invalid supplement id';
        END;

        SELECT id, name_fr, name_ar, price
        INTO v_db_sup
        FROM public.menu_items
        WHERE id = v_sup_id
          AND is_available = true
          AND is_supplement = true;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'Requested supplement is unavailable or invalid';
        END IF;

        v_sup_sum := v_sup_sum + GREATEST(0, v_db_sup.price);
        v_sup_array := v_sup_array || jsonb_build_array(
          jsonb_build_object(
            'id', v_db_sup.id,
            'name_fr', v_db_sup.name_fr,
            'name_ar', v_db_sup.name_ar,
            'price', GREATEST(0, v_db_sup.price)
          )
        );
      END LOOP;
    END IF;

    v_note := NULLIF(left(btrim(regexp_replace(COALESCE(v_line ->> 'note', ''), '[\x00-\x1F\x7F]', '', 'g')), 200), '');
    v_line_total := (v_unit_price + v_sup_sum) * v_qty;
    v_subtotal := v_subtotal + v_line_total;

    v_items_snapshot := v_items_snapshot || jsonb_build_array(
      jsonb_strip_nulls(
        jsonb_build_object(
          'item_id', v_db_item.id,
          'name_fr', v_db_item.name_fr,
          'name_ar', v_db_item.name_ar,
          'size', v_size,
          'qty', v_qty,
          'unit_price', v_unit_price,
          'supplements', v_sup_array,
          'note', v_note,
          'line_total', v_line_total
        )
      )
    );
  END LOOP;

  v_total := v_subtotal + v_delivery_fee;

  -- Thread-safe sequential order number generation
  PERFORM pg_advisory_xact_lock(hashtext('gracias_order_number_seq'));

  SELECT COALESCE(
    MAX(
      CASE
        WHEN o.order_number ~ '^#GR-\d+$'
        THEN substring(o.order_number FROM '^#GR-(\d+)$')::integer
        ELSE 0
      END
    ),
    0
  ) + 1
  INTO v_next_seq
  FROM public.orders o;

  v_order_number := '#GR-' || lpad(v_next_seq::text, 3, '0');

  INSERT INTO public.orders (
    order_number,
    source,
    order_type,
    status,
    table_number,
    customer_phone,
    delivery_address,
    items,
    subtotal,
    delivery_fee,
    total
  )
  VALUES (
    v_order_number,
    'qr',
    p_order_type,
    'pending',
    v_clean_table,
    v_clean_phone,
    v_clean_address,
    v_items_snapshot,
    v_subtotal,
    v_delivery_fee,
    v_total
  )
  RETURNING orders.order_number, orders.created_at, orders.subtotal, orders.delivery_fee, orders.total
  INTO order_number, created_at, subtotal, delivery_fee, total;

  RETURN NEXT;
END;
$$;

REVOKE ALL ON FUNCTION public.place_customer_order(text, text, text, text, jsonb, numeric, numeric, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_customer_order(text, text, text, text, jsonb, numeric, numeric, numeric) TO anon, authenticated;
