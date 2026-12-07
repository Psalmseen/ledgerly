"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { ActionError, orgAction } from "@/lib/safe-action";
import { getMemberInOrg } from "./queries";
import { invitationIdSchema, inviteSchema, memberIdSchema, updateRoleSchema } from "./schemas";

export const inviteMember = orgAction(
  { schema: inviteSchema, permission: { invitation: ["create"] } },
  async ({ email, role }, ctx) => {
    const invite = await auth.api.createInvitation({
      headers: await headers(),
      body: { email, role, organizationId: ctx.org.id },
    });
    revalidatePath(`/${ctx.org.slug}/staff`);
    return { invitationId: invite.id };
  },
);

export const updateMemberRole = orgAction(
  { schema: updateRoleSchema, permission: { member: ["update"] } },
  async ({ memberId, role }, ctx) => {
    const target = await getMemberInOrg(memberId, ctx.org.id);
    if (!target) throw new ActionError("Member not found.", "not_found");
    if (target.userId === ctx.user.id) throw new ActionError("You can't change your own role.");
    if (target.role === "owner") throw new ActionError("The owner's role can't be changed.");
    await auth.api.updateMemberRole({
      headers: await headers(),
      body: { memberId, role, organizationId: ctx.org.id },
    });
    revalidatePath(`/${ctx.org.slug}/staff`);
  },
);

export const removeMember = orgAction(
  { schema: memberIdSchema, permission: { member: ["delete"] } },
  async ({ memberId }, ctx) => {
    const target = await getMemberInOrg(memberId, ctx.org.id);
    if (!target) throw new ActionError("Member not found.", "not_found");
    if (target.role === "owner") throw new ActionError("The owner can't be removed.");
    await auth.api.removeMember({
      headers: await headers(),
      body: { memberIdOrEmail: memberId, organizationId: ctx.org.id },
    });
    revalidatePath(`/${ctx.org.slug}/staff`);
  },
);

export const cancelInvitation = orgAction(
  { schema: invitationIdSchema, permission: { invitation: ["cancel"] } },
  async ({ invitationId }, ctx) => {
    await auth.api.cancelInvitation({ headers: await headers(), body: { invitationId } });
    revalidatePath(`/${ctx.org.slug}/staff`);
  },
);
