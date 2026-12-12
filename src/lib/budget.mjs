// Monthly budgets (v94): pure. Amounts are minor units, like the rest of expenses.
export const ALL_KEY = "_all";

/** drop junk, keep positive whole numbers keyed by a string */
export function cleanBudgets(raw) {
  const out = {};
  if (raw && typeof raw === "object") for (const k of Object.keys(raw)) { const v = Math.round(Number(raw[k])); if (v > 0 && Number.isFinite(v)) out[k] = v; }
  return out;
}

/**
 * sum = summariseExpenses() result. Returns one row per budgeted category (+ the overall one first).
 * state: "ok" | "warn" (>=80%) | "pace" (will pass the limit at the current rate) | "over"
 */
export function budgetStatus(sum, budgets) {
  const b = cleanBudgets(budgets);
  const rows = [];
  const row = (key, limit, spent) => {
    const projected = sum.isCurrent ? Math.round((spent / Math.max(1, sum.elapsed)) * sum.span) : spent;
    const pct = limit ? spent / limit : 0;
    const state = spent > limit ? "over" : sum.isCurrent && projected > limit && pct >= 0.3 ? "pace" : pct >= 0.8 ? "warn" : "ok";
    rows.push({ key, limit, spent, pct, projected, left: limit - spent, state });
  };
  if (b[ALL_KEY]) row(ALL_KEY, b[ALL_KEY], sum.total);
  for (const k of Object.keys(b)) if (k !== ALL_KEY) row(k, b[k], sum.byCat[k] || 0);
  return rows;
}
