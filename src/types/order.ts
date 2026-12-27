import type { MenuItem, SupplementOption } from '../data/menuData';

export interface OrderLineItem {
  lineId: string;
  item: MenuItem;
  quantity: number;
  selectedSupplements: SupplementOption[];
  note: string;
  unitTotal: number;
}
