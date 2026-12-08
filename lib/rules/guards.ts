// Plain range checks for rules that also run in the browser (timers, portion maths):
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

export function assertNumber(
  name: string,
  value: number,
  min: number,
  max: number,
): void {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be a number from ${min} to ${max}.`);
  }
}

export function assertOneOf<T extends string>(
  name: string,
  value: string,
  options: readonly T[],
): asserts value is T {
  if (!(options as readonly string[]).includes(value)) {
    throw new RangeError(`${name} must be one of ${options.join(", ")}.`);
  }
}
