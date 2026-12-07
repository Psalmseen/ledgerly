import { z } from "zod";

/** Roles that can be given by invitation or role change. Ownership is never handed out here. */
export const assignableRoles = ["admin", "manager", "staff"] as const;

export const inviteSchema = z.object({
  email: z.email("Enter a valid email").trim().toLowerCase(),
  role: z.enum(assignableRoles),
});

export const updateRoleSchema = z.object({
  memberId: z.string().min(1),
  role: z.enum(assignableRoles),
});

export const memberIdSchema = z.object({ memberId: z.string().min(1) });
export const invitationIdSchema = z.object({ invitationId: z.string().min(1) });
