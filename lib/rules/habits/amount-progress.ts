import { z } from "zod";

import { percentOf } from "@/lib/rules/progress";

const inputSchema = z.object({
  value: z.number().min(0),
  target: z.number().positive(),
});

export type AmountProgress = {
  value: number;
  target: number;
  percent: number;
  done: boolean;
  remaining: number;
};

export function amountProgress(
  input: z.input<typeof inputSchema>,
): AmountProgress {
  const { value, target } = inputSchema.parse(input);
  return {
    value,
    target,
    percent: percentOf(value, target),
    done: value >= target,
    remaining: Math.max(0, target - value),
  };
}
