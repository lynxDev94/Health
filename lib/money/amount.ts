/** Largest amount the app accepts (€1,000,000.00); the database checks the same. */
export const MAX_AMOUNT_CENTS = 100_000_000;

/**
 * Cents from what was typed: "23.40", "23,40", "23", "€ 1200". One decimal separator
 * ("," or "."), up to two decimals, no thousands separators. Null when it isn't an
 * amount, is zero, or is above the maximum.
 */
export function parseAmountCents(text: string): number | null {
  const cleaned = text.replace(/[\s€]/g, "");
  const match = /^(\d{1,9})(?:[.,](\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;
  const cents =
    Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (cents <= 0 || cents > MAX_AMOUNT_CENTS) return null;
  return cents;
}

/** Whole euros as cents from what was typed ("400", "400.50" → rounded down); null if not one. */
export function parseWholeEuros(text: string): number | null {
  const cents = parseAmountCents(text);
  return cents === null ? null : Math.floor(cents / 100) * 100;
}

const whole = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "€1,240" for whole euros, "€23.40" otherwise; the sign is left to the caller. */
export function formatEuros(cents: number): string {
  const abs = Math.abs(cents);
  return `€${abs % 100 === 0 ? whole.format(abs / 100) : exact.format(abs / 100)}`;
}

/** "€1,240": rounded to whole euros (Home's big numbers). */
export function formatEurosRounded(cents: number): string {
  return `€${whole.format(Math.round(Math.abs(cents) / 100))}`;
}

/** What's left (or over): whole euros, but cents under €1 so −€0.30 never reads "€0 over". */
export function formatLeft(cents: number): string {
  return Math.abs(cents) < 100 ? formatEuros(cents) : formatEurosRounded(cents);
}

/** The amount as it goes back into an input: "23.40", "1200". */
export function amountInputValue(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}

/**
 * The amounts a History search means, or null when it isn't an amount: "23" finds
 * €23.00–€23.99, "23.40" (or "23,4") exactly €23.40.
 */
export function amountSearchRange(
  query: string,
): { min: number; max: number } | null {
  const cents = parseAmountCents(query);
  if (cents === null) return null;
  return /[.,]\d/.test(query)
    ? { min: cents, max: cents }
    : { min: cents, max: cents + 99 };
}
