import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db, type Db } from "@/db";
import { member, organization } from "@/db/schema";

export type Membership = {
  memberId: string;
  role: string;
  org: { id: string; name: string; slug: string };
};

/**
 * The membership of `userId` in the organization with `slug`, or null.
 * Every org-scoped page and action goes through this, so a user can never
 * reach another tenant's data by changing the URL.
 */
export async function findMembership(
  userId: string,
  slug: string,
  database: Db = db,
): Promise<Membership | null> {
  const [row] = await database
    .select({
      memberId: member.id,
      role: member.role,
      orgId: organization.id,
      orgName: organization.name,
      orgSlug: organization.slug,
    })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(and(eq(member.userId, userId), eq(organization.slug, slug)))
    .limit(1);

  if (!row) return null;
  return {
    memberId: row.memberId,
    role: row.role,
    org: { id: row.orgId, name: row.orgName, slug: row.orgSlug },
  };
}

/** All organizations the user belongs to, oldest first. */
export async function listUserOrganizations(userId: string, database: Db = db) {
  return database
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      role: member.role,
    })
    .from(member)
    .innerJoin(organization, eq(member.organizationId, organization.id))
    .where(eq(member.userId, userId))
    .orderBy(asc(member.createdAt));
}
