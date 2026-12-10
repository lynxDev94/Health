/**
 * Opens a date input's native picker. Call it in the same tap handler (browsers only
 * allow it during a user gesture); where it throws or isn't supported, the input gets
 * focus instead.
 */
export function openDatePicker(input: HTMLInputElement | null): void {
  if (!input) return;
  try {
    if (typeof input.showPicker === "function") {
      input.showPicker();
      return;
    }
  } catch {
    // Not allowed here (no user gesture, or an old browser): focus is the fallback.
  }
  input.focus();
}
