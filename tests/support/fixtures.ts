import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { member, organization, user } from "@/db/schema";

/** Creates users, orgs and memberships straight in the database, and cleans them up. */
export function createFixtures() {
  const run = randomUUID().slice(0, 8);
  const userIds: string[] = [];
  const orgIds: string[] = [];

  async function makeUser(name: string) {
    const id = randomUUID();
    await db.insert(user).values({ id, name, email: `${name}-${run}@test.local` });
    userIds.push(id);
    return { id, name, email: `${name}-${run}@test.local` };
  }

  async function makeOrg(slug: string) {
    const id = randomUUID();
    const fullSlug = `${slug}-${run}`;
    await db.insert(organization).values({ id, name: slug, slug: fullSlug, createdAt: new Date() });
    orgIds.push(id);
    return { id, slug: fullSlug };
  }

  async function addMember(orgId: string, userId: string, role: string) {
    await db
      .insert(member)
      .values({ id: randomUUID(), organizationId: orgId, userId, role, createdAt: new Date() });
  }

  async function cleanup() {
    if (orgIds.length) await db.delete(organization).where(inArray(organization.id, orgIds));
    if (userIds.length) await db.delete(user).where(inArray(user.id, userIds));
  }

  return { run, makeUser, makeOrg, addMember, cleanup };
}
