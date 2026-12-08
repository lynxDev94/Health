// No server imports: the scan screen (a client component) uses this. zod/mini keeps the
// browser bundle small; the server validates the same shape with Pydantic.
import * as z from "zod/mini";

import type { DraftItem } from "@/lib/food/constants";

export const SCAN_KINDS = ["photo", "label", "text"] as const;
export type ScanKind = (typeof SCAN_KINDS)[number];

export const CONFIDENCES = ["high", "medium", "low"] as const;
export type Confidence = (typeof CONFIDENCES)[number];

const between = (min: number, max: number) =>
  z.number().check(z.gte(min), z.lte(max));

/** Mirrors backend/food_scan/models.py ScanResponse (contract test: scan_response.json). */
export const scanResponseSchema = z.object({
  scan_id: z.uuid(),
  kind: z.enum(SCAN_KINDS),
  prompt_version: z.string(),
  items: z.array(
    z.object({
      name: z.string().check(z.minLength(1), z.maxLength(80)),
      grams: z.number().check(z.positive(), z.lte(5000)),
      per100: z.object({
        kcal: between(0, 900),
        protein: between(0, 100),
        carbs: between(0, 100),
        fat: between(0, 100),
      }),
      confidence: z.enum(CONFIDENCES),
    }),
  ),
  note: z.nullable(z.string()),
});

export type ScanResponse = z.infer<typeof scanResponseSchema>;

const scanErrorSchema = z.object({ code: z.string(), message: z.string() });
export type ScanError = z.infer<typeof scanErrorSchema>;

export function parseScanResponse(json: unknown): ScanResponse | null {
  const parsed = scanResponseSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

export function parseScanError(json: unknown): ScanError | null {
  const parsed = scanErrorSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

export function toDraftItems(response: ScanResponse): DraftItem[] {
  return response.items.map((item, i) => ({
    key: `scan-${i}`,
    name: item.name,
    grams: item.grams,
    per100: item.per100,
    barcode: null,
    confidence: item.confidence,
  }));
}
