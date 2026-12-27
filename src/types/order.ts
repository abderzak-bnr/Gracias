import type { MenuItem, SupplementOption } from '../data/menuData';

export interface OrderLineItem {
  lineId: string;
  item: MenuItem;
  quantity: number;
  selectedSize?: 'M' | 'L' | 'XL';
  selectedSupplements: SupplementOption[];
  note: string;
  unitTotal: number;
}
