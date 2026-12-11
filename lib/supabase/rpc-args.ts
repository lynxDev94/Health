import type { Database } from "./database.types";

type Functions = Database["public"]["Functions"];
type Args<F extends keyof Functions> = Functions[F]["Args"];

/**
 * Arguments for a database function where some take null. Postgres function parameters
 * accept null (and our functions give it a meaning: a new bill, Skip, no usual amount),
 * but the generated types can't say so. Only the listed keys are widened.
 */
export function rpcArgs<F extends keyof Functions, K extends keyof Args<F>>(
  args: Omit<Args<F>, K> & { [P in K]: Args<F>[P] | null },
): Args<F> {
  return args as Args<F>;
}
