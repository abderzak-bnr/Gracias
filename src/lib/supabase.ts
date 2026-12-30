import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface CategoryRow {
  id: string;
  slug: string;
  name_fr: string;
  name_ar: string;
  subtitle_fr?: string | null;
  subtitle_ar?: string | null;
  sort_order: number;
  created_at?: string;
}

export interface MenuItemSize {
  label: 'M' | 'L' | 'XL';
  price: number;
}

export interface MenuItemRow {
  id: string;
  category_id: string | null;
  name_fr: string;
  name_ar: string;
  description_fr: string;
  description_ar: string;
  price: number;
  sizes: MenuItemSize[] | null;
  image_url: string | null;
  is_best_seller: boolean;
  best_seller_order?: number | null;
  is_chef_choice: boolean;
  is_spicy: boolean;
  is_supplement: boolean;
  is_side?: boolean;
  chef_note_fr: string | null;
  chef_note_ar: string | null;
  supplement_ids: string[] | null;
  sort_order: number;
  is_available: boolean;
  created_at?: string;
}

export interface StoreSettingsRow {
  id: number;
  delivery_fee: number;
  is_accepting_orders: boolean;
  printer_width?: '80mm' | '58mm';
  print_kitchen_copy?: boolean;
  stats_reset_at?: string | null;
  updated_at?: string;
}

export interface OrderSnapshotItem {
  item_id: string;
  name_fr: string;
  name_ar: string;
  size: 'M' | 'L' | 'XL' | null;
  qty: number;
  unit_price: number;
  supplements: Array<{ id: string; name_fr: string; name_ar: string; price: number }>;
  line_total: number;
}

export interface PlaceCustomerOrderArgs {
  p_order_type: 'dine_in' | 'delivery';
  p_table_number: string | null;
  p_customer_phone: string | null;
  p_delivery_address: string | null;
  p_items: OrderSnapshotItem[];
  p_subtotal: number;
  p_delivery_fee: number;
  p_total: number;
}

export interface PlaceCustomerOrderResult {
  order_number: string;
  created_at: string;
}

export interface Database {
  public: {
    Tables: {
      categories: {
        Row: CategoryRow;
        Insert: Omit<CategoryRow, 'created_at'>;
        Update: Partial<Omit<CategoryRow, 'created_at'>>;
      };
      menu_items: {
        Row: MenuItemRow;
        Insert: Omit<MenuItemRow, 'created_at'>;
        Update: Partial<Omit<MenuItemRow, 'created_at'>>;
      };
      store_settings: {
        Row: StoreSettingsRow;
        Insert: Omit<StoreSettingsRow, 'updated_at'>;
        Update: Partial<Omit<StoreSettingsRow, 'updated_at'>>;
      };
    };
    Functions: {
      place_customer_order: {
        Args: PlaceCustomerOrderArgs;
        Returns: PlaceCustomerOrderResult | PlaceCustomerOrderResult[];
      };
    };
  };
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

function isSafeSupabaseEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    // Allow local HTTP only for local Supabase CLI development
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    isSafeSupabaseEndpoint(supabaseUrl) &&
    !supabaseUrl.includes('PASTE_YOUR') &&
    !supabaseAnonKey.includes('PASTE_YOUR')
);

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl, supabaseAnonKey)
  : null;
