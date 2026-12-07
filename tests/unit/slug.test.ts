import { describe, expect, it } from "vitest";
import { slugify, slugSchema } from "@/lib/slug";

describe("slugs", () => {
  it("slugifies business names", () => {
    expect(slugify("Mama Put Kitchen & Bar")).toBe("mama-put-kitchen-bar");
    expect(slugify("  Café Ọlá  ")).toBe("cafe-ola");
  });

  it("rejects reserved and malformed slugs", () => {
    expect(slugSchema.safeParse("dashboard").success).toBe(false);
    expect(slugSchema.safeParse("Bad Slug").success).toBe(false);
    expect(slugSchema.safeParse("ab").success).toBe(false);
    expect(slugSchema.safeParse("acme-store").success).toBe(true);
  });
});
