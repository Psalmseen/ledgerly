import { describe, expect, it } from "vitest";
import { averageCost } from "@/features/purchases/cost";
import { signedTicks } from "@/lib/chart";

describe("averageCost", () => {
  it("weights old and new stock", () => {
    expect(averageCost(10, 1000, 10, 2000)).toBe(1500);
    expect(averageCost(30, 1000, 10, 2000)).toBe(1250);
  });
  it("uses the new price when there was no stock", () => {
    expect(averageCost(0, 1000, 5, 1234)).toBe(1234);
    expect(averageCost(-3, 1000, 5, 1234)).toBe(1234);
  });
});

describe("signedTicks", () => {
  it("spans losses and gains with zero included", () => {
    const t = signedTicks(-250, 900);
    expect(t).toContain(0);
    expect(t[0]).toBeLessThanOrEqual(-250);
    expect(t.at(-1)).toBeGreaterThanOrEqual(900);
  });
  it("handles all-positive data", () => {
    expect(signedTicks(0, 100)[0]).toBe(0);
  });
});
