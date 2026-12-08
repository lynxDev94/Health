import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  optionalNumber,
  optionalText,
  readForm,
  requiredNumber,
  toNumberInput,
} from "./fields";

describe("toNumberInput", () => {
  it("reads a decimal comma and treats blank as unset", () => {
    expect(toNumberInput(" 1,5 ")).toBe("1.5");
    expect(toNumberInput("  ")).toBeUndefined();
    expect(toNumberInput(null)).toBeUndefined();
    expect(toNumberInput(3)).toBe(3);
  });
});

describe("requiredNumber", () => {
  const schema = requiredNumber(z.number().min(30), "Enter your weight.");

  it("parses typed numbers, including a decimal comma", () => {
    expect(schema.parse("82,4")).toBe(82.4);
  });

  it("says what is missing when blank, and asks for a number otherwise", () => {
    expect(schema.safeParse("").error?.issues[0]?.message).toBe(
      "Enter your weight.",
    );
    expect(schema.safeParse("abc").error?.issues[0]?.message).toBe(
      "Enter a number.",
    );
  });

  it("applies the inner limits", () => {
    expect(schema.safeParse("12").success).toBe(false);
  });
});

describe("optionalNumber", () => {
  it("accepts blank as undefined", () => {
    const schema = optionalNumber(z.number().min(40));
    expect(schema.parse("")).toBeUndefined();
    expect(schema.parse("85,5")).toBe(85.5);
  });
});

describe("optionalText", () => {
  const schema = optionalText(10, "Too long.");

  it("trims, and turns blank into null", () => {
    expect(schema.parse("  knee  ")).toBe("knee");
    expect(schema.parse("   ")).toBeNull();
    expect(schema.parse(undefined)).toBeNull();
  });

  it("enforces the limit after trimming", () => {
    expect(schema.safeParse("x".repeat(11)).error?.issues[0]?.message).toBe(
      "Too long.",
    );
    expect(schema.parse(`  ${"x".repeat(10)}  `)).toBe("x".repeat(10));
  });
});

describe("readForm", () => {
  it("reads single and multi fields as strings only", () => {
    const form = new FormData();
    form.set("name", "Ana");
    form.append("tags", "a");
    form.append("tags", "b");
    form.set("file", new Blob(["x"]));
    expect(
      readForm(form, { single: ["name", "file", "absent"], multi: ["tags"] }),
    ).toEqual({ name: "Ana", tags: ["a", "b"] });
  });
});
