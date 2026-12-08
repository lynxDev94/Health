import { describe, expect, it, vi } from "vitest";

import { fetchProduct, parseProduct } from "./open-food-facts-client";

const product = {
  status: 1,
  product: {
    product_name: "Skyr natural",
    brands: "Arla, Arla Foods",
    nutriments: {
      "energy-kcal_100g": 63,
      proteins_100g: "11",
      carbohydrates_100g: 4,
      fat_100g: 0.2,
    },
  },
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("parseProduct", () => {
  it("reads per-100 g values and a name with the first brand", () => {
    expect(parseProduct(product)).toEqual({
      status: "found",
      name: "Skyr natural · Arla",
      per100: { kcal: 63, protein: 11, carbs: 4, fat: 0.2 },
    });
  });

  it("converts kJ when kcal is missing", () => {
    const result = parseProduct({
      status: 1,
      product: { product_name: "Oats", nutriments: { energy_100g: 1556 } },
    });
    expect(result).toMatchObject({
      status: "found",
      per100: { kcal: 371.9, protein: 0 },
    });
  });

  it("is not found without an energy value or a product", () => {
    expect(
      parseProduct({
        status: 1,
        product: { product_name: "Water", nutriments: {} },
      }),
    ).toEqual({ status: "not_found" });
    expect(parseProduct({ status: 0 })).toEqual({ status: "not_found" });
    expect(parseProduct("nonsense")).toEqual({ status: "not_found" });
  });

  it("clamps impossible values", () => {
    const result = parseProduct({
      status: 1,
      product: { nutriments: { "energy-kcal_100g": 5000, fat_100g: -3 } },
    });
    expect(result).toEqual({
      status: "found",
      name: "Scanned product",
      per100: { kcal: 900, protein: 0, carbs: 0, fat: 0 },
    });
  });
});

describe("fetchProduct", () => {
  it("returns the parsed product", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(product));
    await expect(
      fetchProduct("7310865004703", fetchImpl),
    ).resolves.toMatchObject({
      status: "found",
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      expect.stringContaining("/api/v2/product/7310865004703?"),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("treats 404 as not found", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ status: 0 }, 404));
    await expect(fetchProduct("7310865004703", fetchImpl)).resolves.toEqual({
      status: "not_found",
    });
  });

  it("throws on server errors and timeouts, so they aren't cached", async () => {
    await expect(
      fetchProduct(
        "7310865004703",
        vi.fn(async () => jsonResponse({}, 503)),
      ),
    ).rejects.toThrow();
    await expect(
      fetchProduct(
        "7310865004703",
        vi.fn(async () => {
          throw new DOMException("timed out", "TimeoutError");
        }),
      ),
    ).rejects.toThrow();
  });

  it("refuses an oversized answer before parsing it", async () => {
    const big = new Response("{}", {
      headers: { "Content-Length": String(1024 * 1024) },
    });
    await expect(
      fetchProduct(
        "7310865004703",
        vi.fn(async () => big),
      ),
    ).rejects.toThrow("too large");
  });

  it("never calls out for a malformed barcode", async () => {
    const fetchImpl = vi.fn();
    await expect(fetchProduct("12ab", fetchImpl)).resolves.toEqual({
      status: "not_found",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
