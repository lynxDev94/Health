/**
 * Whether saving a program that isn't active should make it the active one. True for
 * the first real program: it has training days and no other program has any (the only
 * other is the empty "My plan" made when a plan screen first opened). With several real
 * programs the user picks the active one themselves.
 */
export function activateOnSave(input: {
  isActive: boolean;
  /** the saved template's day types (null = rest) */
  savedDays: readonly (string | null)[];
  /** whether each other program's template has a training day */
  othersHaveTraining: readonly boolean[];
}): boolean {
  if (input.isActive) return false;
  if (!input.savedDays.some((type) => type !== null)) return false;
  return input.othersHaveTraining.every((has) => !has);
}
