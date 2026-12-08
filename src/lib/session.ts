import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { can } from "@/lib/permissions";
import { findMembership } from "@/features/organizations/queries";
import { auth } from "@/lib/auth";

/** The current session, read once per request. */
export const getSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user;
}

/** The signed-in user's membership in `slug`; 404 when they are not a member. */
export const requireMembership = cache(async (slug: string) => {
  const user = await requireUser();
  const membership = await findMembership(user.id, slug);
  if (!membership) notFound();
  return { user, ...membership };
});

/** Membership for the money-out and profit pages: managers and up, 404 otherwise. */
export const requireFinance = cache(async (slug: string) => {
  const membership = await requireMembership(slug);
  if (!can(membership.role, { finance: ["read"] })) notFound();
  return membership;
});
