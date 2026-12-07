import { describe, expect, it } from "vitest";
import { formatMoney, taxCents, toCents } from "@/lib/money";

describe("money", () => {
  it("converts to cents without float drift", () => {
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(0.1 + 0.2)).toBe(30);
  });

  it("rejects non-finite amounts", () => {
    expect(() => toCents(Number.NaN)).toThrow();
  });

  it("computes tax in basis points", () => {
    expect(taxCents(10_000, 750)).toBe(750);
    expect(taxCents(333, 750)).toBe(25);
  });

  it("formats currency", () => {
    expect(formatMoney(123_456, "USD")).toBe("$1,234.56");
  });
});
