import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "@/db";
import { organization, user } from "@/db/schema";
import { findMembership, listUserOrganizations } from "@/features/organizations/queries";
import { auth } from "@/lib/auth";

/**
 * Runs against a real Postgres (DATABASE_URL) through Better Auth's server API,
 * the same calls the app makes, to prove tenants are isolated and roles enforced.
 */
const run = randomUUID().slice(0, 8);
const createdUserIds: string[] = [];
const createdOrgIds: string[] = [];

async function signUp(name: string) {
  const email = `${name}-${run}@test.local`;
  const res = await auth.api.signUpEmail({
    body: { name, email, password: "correct-horse-battery" },
    returnHeaders: true,
  });
  createdUserIds.push(res.response.user.id);
  const cookie = res.headers.get("set-cookie")!.split(";")[0];
  return { id: res.response.user.id, email, headers: new Headers({ cookie }) };
}

async function createOrg(headers: Headers, slug: string) {
  const org = await auth.api.createOrganization({
    headers,
    body: { name: slug, slug: `${slug}-${run}` },
  });
  createdOrgIds.push(org!.id);
  return org!;
}

let alice: Awaited<ReturnType<typeof signUp>>;
let bob: Awaited<ReturnType<typeof signUp>>;
let aliceOrg: Awaited<ReturnType<typeof createOrg>>;
let bobOrg: Awaited<ReturnType<typeof createOrg>>;

beforeAll(async () => {
  alice = await signUp("alice");
  bob = await signUp("bob");
  aliceOrg = await createOrg(alice.headers, "alice-shop");
  bobOrg = await createOrg(bob.headers, "bob-shop");
});

afterAll(async () => {
  if (createdOrgIds.length)
    await db.delete(organization).where(inArray(organization.id, createdOrgIds));
  if (createdUserIds.length) await db.delete(user).where(inArray(user.id, createdUserIds));
});

describe("tenant isolation", () => {
  it("makes the creator the owner of their organization", async () => {
    const m = await findMembership(alice.id, aliceOrg.slug);
    expect(m?.role).toBe("owner");
    expect(m?.org.id).toBe(aliceOrg.id);
  });

  it("does not let a user reach another organization by slug", async () => {
    expect(await findMembership(alice.id, bobOrg.slug)).toBeNull();
    expect(await findMembership(bob.id, aliceOrg.slug)).toBeNull();
  });

  it("lists only the user's own organizations", async () => {
    const orgs = await listUserOrganizations(alice.id);
    expect(orgs.map((o) => o.slug)).toEqual([aliceOrg.slug]);
  });

  it("rejects invitations to an organization the user is not in", async () => {
    await expect(
      auth.api.createInvitation({
        headers: alice.headers,
        body: { email: `mallory-${run}@test.local`, role: "staff", organizationId: bobOrg.id },
      }),
    ).rejects.toThrow();
  });
});

describe("roles", () => {
  it("lets an invited staff member join but not invite others", async () => {
    const carol = await signUp("carol");
    const invite = await auth.api.createInvitation({
      headers: alice.headers,
      body: { email: carol.email, role: "staff", organizationId: aliceOrg.id },
    });
    await auth.api.acceptInvitation({ headers: carol.headers, body: { invitationId: invite.id } });

    expect((await findMembership(carol.id, aliceOrg.slug))?.role).toBe("staff");

    await expect(
      auth.api.createInvitation({
        headers: carol.headers,
        body: { email: `dave-${run}@test.local`, role: "staff", organizationId: aliceOrg.id },
      }),
    ).rejects.toThrow();
  });

  it("refuses reserved organization slugs", async () => {
    await expect(
      auth.api.createOrganization({
        headers: alice.headers,
        body: { name: "x", slug: "dashboard" },
      }),
    ).rejects.toThrow(/reserved/);
  });
});
