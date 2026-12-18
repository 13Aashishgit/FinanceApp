/**
 * First function in the app.
 * Turns a rupee string into whole paise so later totals never use decimals.
 * "1,250.50" becomes 125050.
 */
export function rupeesToPaise(amount: string): number {
  const normalized = amount.replace(/,/g, "").trim();
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(normalized);

  if (!match) {
    throw new Error("Use an amount like 1250.50");
  }

  const sign = match[1] === "-" ? -1 : 1;
  const rupees = Number(match[2]);
  const paise = Number((match[3] ?? "").padEnd(2, "0"));

  return sign * (rupees * 100 + paise);
}
