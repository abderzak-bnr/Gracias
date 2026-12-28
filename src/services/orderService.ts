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

function mapSnapshotItems(items: OrderLineItem[]): OrderSnapshotItem[] {
  return items.map((line) => {
    const basePrice =
      line.item.sizes?.find((s) => s.label === line.selectedSize)?.price ??
      line.item.price;

    return {
      item_id: line.item.id,
      name_fr: line.item.name.fr,
      name_ar: line.item.name.ar,
      size: line.selectedSize ?? null,
      qty: line.quantity,
      unit_price: basePrice,
      supplements: line.selectedSupplements.map((s) => ({
        id: s.id,
        name_fr: s.name.fr,
        name_ar: s.name.ar,
        price: s.price,
      })),
      line_total: line.unitTotal * line.quantity,
    };
  });
}

export async function submitCustomerOrder(
  input: SubmitOrderInput
): Promise<SubmitOrderResponse> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      orderNumber: generateLocalOrderNumber(),
      createdAt: new Date().toISOString(),
    };
  }

  const rpcArgs = {
    p_order_type:
      input.fulfillment === 'dine-in'
        ? ('dine_in' as const)
        : ('delivery' as const),
    p_table_number:
      input.fulfillment === 'dine-in' ? input.tableNumber || null : null,
    p_customer_phone:
      input.fulfillment === 'delivery' ? input.phone || null : null,
    p_delivery_address:
      input.fulfillment === 'delivery' ? input.address || null : null,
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
    throw new Error(error?.message || 'Failed to place order');
  }

  const row: PlaceCustomerOrderResult = Array.isArray(data) ? data[0] : data;

  if (!row?.order_number) {
    throw new Error('Invalid order response from server');
  }

  return {
    orderNumber: row.order_number,
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}
