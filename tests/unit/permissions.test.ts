import { describe, expect, it } from "vitest";
import { can } from "@/lib/permissions";

describe("role permissions", () => {
  it("lets every role work with customers and orders", () => {
    for (const role of ["owner", "admin", "manager", "staff"]) {
      expect(can(role, { customer: ["create"], order: ["create"] })).toBe(true);
    }
  });

  it("keeps staff out of products, billing and team management", () => {
    expect(can("staff", { product: ["update"] })).toBe(false);
    expect(can("staff", { invoice: ["void"] })).toBe(false);
    expect(can("staff", { invitation: ["create"] })).toBe(false);
  });

  it("lets managers bill but not manage the team", () => {
    expect(can("manager", { invoice: ["create", "void"], payment: ["create"] })).toBe(true);
    expect(can("manager", { member: ["update"] })).toBe(false);
  });

  it("reserves org settings and deletion for the owner", () => {
    expect(can("admin", { settings: ["update"] })).toBe(false);
    expect(can("admin", { organization: ["delete"] })).toBe(false);
    expect(can("owner", { settings: ["update"], organization: ["delete"] })).toBe(true);
  });

  it("denies unknown roles", () => {
    expect(can("hacker", { customer: ["create"] })).toBe(false);
  });
});
