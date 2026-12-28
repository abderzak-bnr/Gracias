export type AdminLanguage = 'fr' | 'ar';

export type AdminTabId = 'orders' | 'pos' | 'menu' | 'stats' | 'settings';

export type PrinterWidth = '80mm' | '58mm';

export type AdminOrderStatus =
  | 'pending'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'completed'
  | 'rejected';

export interface AdminCategory {
  id: string;
  slug: string;
  name_fr: string;
  name_ar: string;
  sort_order: number;
}

export interface AdminMenuItem {
  id: string;
  category_id: string | null;
  name_fr: string;
  name_ar: string;
  price: number;
  sizes: Array<{ label: 'M' | 'L' | 'XL'; price: number }> | null;
  image_url: string | null;
  is_available: boolean;
  is_best_seller: boolean;
  best_seller_order: number | null;
  is_chef_choice: boolean;
  is_supplement: boolean;
  is_side?: boolean;
  sort_order: number;
}

export interface AdminOrderSupplement {
  id: string;
  name_fr: string;
  name_ar: string;
  price: number;
}

export interface AdminOrderItem {
  item_id: string;
  name_fr: string;
  name_ar: string;
  size: 'M' | 'L' | 'XL' | null;
  qty: number;
  unit_price: number;
  supplements: AdminOrderSupplement[];
  line_total: number;
}

export interface AdminOrder {
  id: string;
  order_number: string;
  source: 'qr' | 'pos' | string;
  order_type: 'dine_in' | 'delivery';
  status: AdminOrderStatus;
  table_number: string | null;
  customer_phone: string | null;
  delivery_address: string | null;
  items: AdminOrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  rejection_reason: string | null;
  printed_at: string | null;
  created_at: string;
}

export interface AdminStoreSettings {
  id: number;
  delivery_fee: number;
  is_accepting_orders: boolean;
  printer_width: PrinterWidth;
  print_kitchen_copy: boolean;
  stats_reset_at?: string | null;
  updated_at?: string;
}
