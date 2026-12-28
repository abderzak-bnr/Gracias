import type { MenuItem, SupplementOption } from '../data/menuData';

export type FulfillmentMode = 'dine-in' | 'delivery';

export interface OrderLineItem {
  lineId: string;
  item: MenuItem;
  quantity: number;
  selectedSize?: 'M' | 'L' | 'XL';
  selectedSupplements: SupplementOption[];
  note: string;
  unitTotal: number;
}

export interface OrderRecord {
  id: string;
  timestamp: string;
  items: OrderLineItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  fulfillment: FulfillmentMode;
  tableNumber?: string;
  phone?: string;
  address?: string;
}
