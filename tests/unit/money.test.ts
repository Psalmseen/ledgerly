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

describe("parseMoneyInput", async () => {
  const { parseMoneyInput, centsToInput } = await import("@/lib/money");
  it("parses typed amounts", () => {
    expect(parseMoneyInput("1,299.50")).toBe(129950);
    expect(parseMoneyInput("7")).toBe(700);
    expect(parseMoneyInput(" 0.1 ")).toBe(10);
  });
  it("rejects junk and extra decimals", () => {
    expect(parseMoneyInput("12.345")).toBeUndefined();
    expect(parseMoneyInput("-5")).toBeUndefined();
    expect(parseMoneyInput("abc")).toBeUndefined();
  });
  it("round-trips", () => {
    expect(centsToInput(129950)).toBe("1299.50");
  });
});
