import { z } from "zod";

import type { Macros } from "@/lib/rules/nutrition/types";

import { BARCODE_PATTERN } from "./schema";

export const OFF_TIMEOUT_MS = 5000;
/** Product answers are a few KB; anything this big is not a product. */
const MAX_RESPONSE_BYTES = 512 * 1024;
// Open Food Facts asks clients to identify themselves. Generic on purpose: no personal details.
const USER_AGENT = "HealthApp/0.1 (private non-commercial app)";
const KJ_PER_KCAL = 4.184;

export type BarcodeLookup =
  | { status: "found"; name: string; per100: Macros }
  /** not in the database, or no kcal value to work with */
  | { status: "not_found" };

/** Numbers in Open Food Facts come as numbers or numeric strings; anything else is unknown. */
const nutrient = z.preprocess(
  (value) =>
    typeof value === "string" ? Number(value.replace(",", ".")) : value,
  z.number().finite().nonnegative().optional().catch(undefined),
);

const productSchema = z.object({
  product_name: z.string().optional().catch(undefined),
  brands: z.string().optional().catch(undefined),
  nutriments: z
    .object({
      "energy-kcal_100g": nutrient,
      energy_100g: nutrient,
      proteins_100g: nutrient,
      carbohydrates_100g: nutrient,
      fat_100g: nutrient,
    })
    .catch({}),
});

const responseSchema = z.object({
  status: z.number().optional(),
  product: productSchema.optional(),
});

const clamp = (value: number, max: number) =>
  Math.min(max, Math.max(0, Math.round(value * 10) / 10));

/** Turns an Open Food Facts product response into per-100 g values. */
export function parseProduct(json: unknown): BarcodeLookup {
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success || parsed.data.status === 0 || !parsed.data.product)
    return { status: "not_found" };
  const { product } = parsed.data;
  const n = product.nutriments;
  const kcal =
    n["energy-kcal_100g"] ??
    (n.energy_100g === undefined ? undefined : n.energy_100g / KJ_PER_KCAL);
  if (kcal === undefined) return { status: "not_found" };

  const name = [
    product.product_name?.trim(),
    product.brands?.split(",")[0]?.trim(),
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 80);
  return {
    status: "found",
    name: name || "Scanned product",
    per100: {
      kcal: clamp(kcal, 900),
      protein: clamp(n.proteins_100g ?? 0, 100),
      carbs: clamp(n.carbohydrates_100g ?? 0, 100),
      fat: clamp(n.fat_100g ?? 0, 100),
    },
  };
}

/**
 * Looks a barcode up on Open Food Facts. Throws on network errors and timeouts (so they
 * are never cached); a 404 is "not found".
 */
export async function fetchProduct(
  barcode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<BarcodeLookup> {
  if (!BARCODE_PATTERN.test(barcode)) return { status: "not_found" };
  const url = `https://world.openfoodfacts.org/api/v2/product/${barcode}?fields=product_name,brands,nutriments`;
  const response = await fetchImpl(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(OFF_TIMEOUT_MS),
  });
  if (response.status === 404) return { status: "not_found" };
  if (!response.ok)
    throw new Error(`Open Food Facts answered ${response.status}.`);
  if (Number(response.headers.get("content-length") ?? 0) > MAX_RESPONSE_BYTES)
    throw new Error("Open Food Facts answer is too large.");
  return parseProduct(await response.json());
}
