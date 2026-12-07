import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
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
