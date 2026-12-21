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

/**
 * Formats an integer digit string using Indian comma grouping (e.g. "125000" -> "1,25,000").
 */
function formatIndianInteger(digits: string): string {
  if (digits.length <= 3) {
    return digits;
  }

  const lastThree = digits.slice(-3);
  const leading = digits.slice(0, -3);
  const groupedLeading = leading.replace(/\B(?=(\d{2})+(?!\d))/g, ",");

  return `${groupedLeading},${lastThree}`;
}

/**
 * Second function in the app.
 * Turns whole paise back into a formatted rupee string with Indian commas.
 * 125050 becomes "1,250.50".
 */
export function paiseToRupees(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw new Error("Paise must be a whole number");
  }

  const sign = paise < 0 ? "-" : "";
  const absPaise = Math.abs(paise);
  const rupeesPart = Math.floor(absPaise / 100).toString();
  const paisePart = String(absPaise % 100).padStart(2, "0");

  return `${sign}${formatIndianInteger(rupeesPart)}.${paisePart}`;
}
