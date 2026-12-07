import "server-only";
import { z } from "zod";
import { findMembership } from "@/features/organizations/queries";
import { DEMO_READ_ONLY_MESSAGE, isDemoUser } from "@/lib/demo";
import { can, type Permission } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

export type OrgContext = {
  user: { id: string; name: string; email: string };
  org: { id: string; name: string; slug: string };
  memberId: string;
  role: string;
};

export class ActionError extends Error {}

/**
 * Wraps an org-scoped server action with the checks every mutation needs:
 * signed in, member of the org in the URL, role allows the action, input valid.
 * Errors come back as a typed result instead of a thrown exception.
 */
export function orgAction<S extends z.ZodType, T>(
  options: { schema: S; permission?: Permission },
  handler: (input: z.infer<S>, ctx: OrgContext) => Promise<T>,
) {
  return async (orgSlug: string, rawInput: z.input<S>): Promise<ActionResult<T>> => {
    const session = await getSession();
    if (!session) return { ok: false, error: "You need to sign in again." };
    if (isDemoUser(session.user)) return { ok: false, error: DEMO_READ_ONLY_MESSAGE };

    const membership = await findMembership(session.user.id, orgSlug);
    if (!membership) return { ok: false, error: "Organization not found." };

    if (options.permission && !can(membership.role, options.permission)) {
      return { ok: false, error: "Your role doesn't allow this action." };
    }

    const parsed = options.schema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Please fix the highlighted fields.",
        fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
      };
    }

    try {
      const data = await handler(parsed.data, {
        user: session.user,
        org: membership.org,
        memberId: membership.memberId,
        role: membership.role,
      });
      return { ok: true, data };
    } catch (error) {
      if (error instanceof ActionError) return { ok: false, error: error.message };
      // Better Auth API errors carry a safe, user-facing message.
      if (error && typeof error === "object" && "body" in error) {
        const body = (error as { body?: { message?: string } }).body;
        if (body?.message) return { ok: false, error: body.message };
      }
      console.error(error);
      return { ok: false, error: "Something went wrong. Please try again." };
    }
  };
}
