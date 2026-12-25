export interface ShareableIngredient {
  quantity: number | null;
  unit: string | null;
  quantityText: string | null;
  note: string | null;
  ingredient: { name: string };
}

/**
 * Quantity already scaled to the servings currently on screen. It lives here —
 * and not in the page — so every screen that shows a quantity scales it the
 * same way.
 */
export function formatScaledQuantity(ing: ShareableIngredient, factor: number): string {
  // `quantity` wins over `quantityText`. The generator fills both columns
  // (quantity: 400 + quantityText: "400 g"), and looking at the text first meant
  // scaling never ran: the servings selector did nothing at all.
  // The PRD contract is that quantityText is only for the non-scalable.
  if (ing.quantity != null) {
    const scaled = ing.quantity * factor;
    const formatted = Number.isInteger(scaled) ? scaled.toString() : scaled.toFixed(1);
    return `${formatted}${ing.unit ? ` ${ing.unit}` : ""}`;
  }
  return ing.quantityText ?? "";
}
