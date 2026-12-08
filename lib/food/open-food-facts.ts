import "server-only";

import { cacheLife } from "next/cache";

import { type BarcodeLookup, fetchProduct } from "./open-food-facts-client";

/**
 * Barcode lookup, cached for days on the server (products rarely change, and both users
 * scan the same things). Errors are thrown, so a failed lookup is never cached.
 */
export async function lookupBarcode(barcode: string): Promise<BarcodeLookup> {
  "use cache";
  cacheLife("days");
  return fetchProduct(barcode);
}
