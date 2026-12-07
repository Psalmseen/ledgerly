"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "@/env";
import { auth } from "@/lib/auth";

/** Signs the visitor in as the read-only demo owner and opens the demo dashboard. */
export async function startDemo() {
  if (!env.DEMO_PASSWORD) redirect("/sign-up");
  await auth.api.signInEmail({
    headers: await headers(),
    body: { email: env.DEMO_EMAIL, password: env.DEMO_PASSWORD },
  });
  redirect("/demo");
}
