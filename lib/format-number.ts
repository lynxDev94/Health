// No imports on purpose: client components use this, and it must not pull in Zod.
const numberFormat = new Intl.NumberFormat("en-US");

export function formatNumber(value: number): string {
  return numberFormat.format(value);
}
