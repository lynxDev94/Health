import { type PeriodSnapshot, restorePeriod } from "@/app/(app)/money/actions";

/** Undo of a deleted salary; its reason shows when it fails ("A period already starts…"). */
export async function undoPeriodDelete(
  snapshot: PeriodSnapshot,
): Promise<{ ok: boolean; undoError?: string }> {
  const result = await restorePeriod(snapshot);
  return result.ok ? result : { ok: false, undoError: result.error };
}
