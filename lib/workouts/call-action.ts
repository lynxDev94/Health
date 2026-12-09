import { unstable_rethrow } from "next/navigation";

export type ActionOutcome = { ok: true } | { ok: false; error: string };

export const OFFLINE_ERROR = "Not saved. Check your connection and try again.";

/**
 * Calls a Server Action from a client component. A dropped connection makes the call
 * throw, which would otherwise replace the whole screen with the error boundary;
 * here it becomes an inline error. Framework interrupts (redirects) pass through.
 */
export async function callAction<T extends ActionOutcome>(
  action: () => Promise<T>,
): Promise<T | { ok: false; error: string }> {
  try {
    return await action();
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, error: OFFLINE_ERROR };
  }
}
