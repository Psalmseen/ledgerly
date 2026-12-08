/** Weighted average unit cost after adding stock bought at a new price. */
export function averageCost(
  oldQty: number,
  oldCostCents: number,
  addQty: number,
  addCostCents: number,
) {
  const have = Math.max(0, oldQty);
  const qty = have + addQty;
  if (qty === 0) return addCostCents;
  return Math.round((have * oldCostCents + addQty * addCostCents) / qty);
}
