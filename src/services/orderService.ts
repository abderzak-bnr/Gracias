import { sanitizeText, validateCustomerOrderInput } from '../lib/security';
import {
  isSupabaseConfigured,
  supabase,
  type OrderSnapshotItem,
  type PlaceCustomerOrderResult,
} from '../lib/supabase';
import type { FulfillmentMode, OrderLineItem } from '../types/order';

const ORDER_COUNTER_STORAGE_KEY = 'gracias_order_counter';

export interface SubmitOrderInput {
  fulfillment: FulfillmentMode;
  tableNumber?: string;
  phone?: string;
  address?: string;
  items: OrderLineItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
}

export interface SubmitOrderResponse {
  orderNumber: string;
  createdAt: string;
  subtotal?: number;
  deliveryFee?: number;
  total?: number;
}

function generateLocalOrderNumber(): string {
  try {
    const current = Number(
      window.localStorage.getItem(ORDER_COUNTER_STORAGE_KEY) ?? '0'
    );
    const next = Number.isFinite(current) && current >= 0 ? current + 1 : 1;
    window.localStorage.setItem(ORDER_COUNTER_STORAGE_KEY, String(next));
    return `#GR-${String(next).padStart(3, '0')}`;
  } catch {
    return `#GR-${String(Math.floor(100 + Math.random() * 900))}`;
  }
}

function mapSnapshotItems(
  items: OrderLineItem[]
): Array<OrderSnapshotItem & { note?: string }> {
  return items.map((line) => {
    const basePrice =
      line.item.sizes?.find((s) => s.label === line.selectedSize)?.price ??
      line.item.price;
    const cleanNote = sanitizeText(line.note, 200);

    return {
      item_id: line.item.id,
      name_fr: sanitizeText(line.item.name.fr, 120),
      name_ar: sanitizeText(line.item.name.ar, 120),
      size: line.selectedSize ?? null,
      qty: line.quantity,
      unit_price: basePrice,
      supplements: line.selectedSupplements.map((s) => ({
        id: s.id,
        name_fr: sanitizeText(s.name.fr, 120),
        name_ar: sanitizeText(s.name.ar, 120),
        price: s.price,
      })),
      ...(cleanNote ? { note: cleanNote } : {}),
      line_total: line.unitTotal * line.quantity,
    };
  });
}

export async function submitCustomerOrder(
  input: SubmitOrderInput
): Promise<SubmitOrderResponse> {
  const check = validateCustomerOrderInput(input);
  if (!check.ok) {
    throw new Error(check.error);
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      orderNumber: generateLocalOrderNumber(),
      createdAt: new Date().toISOString(),
      subtotal: input.subtotal,
      deliveryFee: input.deliveryFee,
      total: input.total,
    };
  }

  const cleanTable =
    input.fulfillment === 'dine-in'
      ? sanitizeText(input.tableNumber ?? '', 20) || null
      : null;
  const cleanPhone =
    input.fulfillment === 'delivery'
      ? sanitizeText(input.phone ?? '', 20) || null
      : null;
  const cleanAddress =
    input.fulfillment === 'delivery'
      ? sanitizeText(input.address ?? '', 300) || null
      : null;

  const rpcArgs = {
    p_order_type:
      input.fulfillment === 'dine-in'
        ? ('dine_in' as const)
        : ('delivery' as const),
    p_table_number: cleanTable,
    p_customer_phone: cleanPhone,
    p_delivery_address: cleanAddress,
    p_items: mapSnapshotItems(input.items),
    p_subtotal: input.subtotal,
    p_delivery_fee: input.deliveryFee,
    p_total: input.total,
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc(
    'place_customer_order',
    rpcArgs
  );

  if (error || !data) {
    throw new Error('Failed to place order');
  }

  const row = (Array.isArray(data) ? data[0] : data) as
    | (PlaceCustomerOrderResult & {
        subtotal?: number;
        delivery_fee?: number;
        total?: number;
      })
    | undefined;

  if (!row?.order_number) {
    throw new Error('Invalid order response from server');
  }

  return {
    orderNumber: row.order_number,
    createdAt: row.created_at ?? new Date().toISOString(),
    subtotal:
      typeof row.subtotal === 'number' || typeof row.subtotal === 'string'
        ? Number(row.subtotal)
        : undefined,
    deliveryFee:
      typeof row.delivery_fee === 'number' ||
      typeof row.delivery_fee === 'string'
        ? Number(row.delivery_fee)
        : undefined,
    total:
      typeof row.total === 'number' || typeof row.total === 'string'
        ? Number(row.total)
        : undefined,
  };
}
