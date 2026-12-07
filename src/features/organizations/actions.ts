"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { DEMO_READ_ONLY_MESSAGE, isDemoUser } from "@/lib/demo";
import type { ActionResult } from "@/lib/safe-action";
import { slugSchema } from "@/lib/slug";

const createOrgSchema = z.object({
  name: z.string().trim().min(2, "Use at least 2 characters").max(80),
  slug: slugSchema,
});

export async function createOrganization(
  input: z.input<typeof createOrgSchema>,
): Promise<ActionResult<{ slug: string }>> {
  const parsed = createOrgSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please fix the highlighted fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }
  try {
    // auth.api calls from the server bypass the HTTP hooks, so check the demo here too.
    const session = await auth.api.getSession({ headers: await headers() });
    if (isDemoUser(session?.user)) return { ok: false, error: DEMO_READ_ONLY_MESSAGE };
    const org = await auth.api.createOrganization({
      headers: await headers(),
      body: { name: parsed.data.name, slug: parsed.data.slug },
    });
    if (!org) return { ok: false, error: "Could not create the organization." };
    return { ok: true, data: { slug: org.slug } };
  } catch (error) {
    const message = (error as { body?: { message?: string } }).body?.message;
    return { ok: false, error: message ?? "Could not create the organization." };
  }
}
