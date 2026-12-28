export type SupplementLike =
  | string
  | {
      name_fr?: string;
      name_ar?: string;
      name?: { fr?: string; ar?: string };
    };

export interface FormatOrderItemParams {
  nameFr: string;
  nameAr?: string;
  size?: string | null;
  supplements?: SupplementLike[];
  lang: 'fr' | 'ar';
  qty?: number;
}

export function extractSupplementName(
  sup: SupplementLike,
  lang: 'fr' | 'ar'
): string {
  if (typeof sup === 'string') return sup.trim();
  if (lang === 'ar') {
    return (
      sup.name_ar?.trim() ||
      sup.name?.ar?.trim() ||
      sup.name_fr?.trim() ||
      sup.name?.fr?.trim() ||
      ''
    );
  }
  return (
    sup.name_fr?.trim() ||
    sup.name?.fr?.trim() ||
    sup.name_ar?.trim() ||
    sup.name?.ar?.trim() ||
    ''
  );
}

/**
 * Formats an order item line with inline "+" supplements:
 * - With supplements: "1× Le DZ + Camembert + Cheddar" / "1× برغر ديزاد + كامومبير + شيدر"
 * - Without supplements: "1× Le DZ" (never a trailing "+")
 */
export function formatOrderItemLine({
  nameFr,
  nameAr,
  size,
  supplements,
  lang,
  qty,
}: FormatOrderItemParams): string {
  const dishName =
    lang === 'ar' ? nameAr?.trim() || nameFr.trim() : nameFr.trim();
  const sizePart = size ? ` ${size.trim()}` : '';
  const prefix = qty !== undefined ? `${qty}× ` : '';
  const base = `${prefix}${dishName}${sizePart}`;

  const supNames = (supplements ?? [])
    .map((s) => extractSupplementName(s, lang))
    .filter(Boolean);

  if (supNames.length === 0) {
    return base;
  }

  return `${base} + ${supNames.join(' + ')}`;
}
