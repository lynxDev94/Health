// Plain range checks for rules that also run in the browser (timers, load preview):
// they keep Zod out of the client bundle.

export function assertInt(
  name: string,
  value: number,
  min: number,
  max: number,
): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(
      `${name} must be a whole number from ${min} to ${max}.`,
    );
  }
}
