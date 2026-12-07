import { env } from "@/env";

export const DEMO_READ_ONLY_MESSAGE =
  "This is a read-only demo. Create a free account to try changes.";

/** The demo account can look at everything and change nothing. */
export function isDemoUser(u: { email: string } | null | undefined) {
  return !!u && u.email.toLowerCase() === env.DEMO_EMAIL.toLowerCase();
}

export const demoEnabled = () => Boolean(env.DEMO_PASSWORD);
