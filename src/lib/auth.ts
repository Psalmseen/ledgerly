import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { APIError } from "better-auth/api";
import { organization } from "better-auth/plugins";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { env } from "@/env";
import { ac, roles } from "@/lib/permissions";
import { slugSchema } from "@/lib/slug";

const github =
  env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
    ? { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } }
    : undefined;

export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  socialProviders: github,
  plugins: [
    organization({
      ac,
      roles,
      creatorRole: "owner",
      invitationExpiresIn: 60 * 60 * 24 * 7,
      // Email delivery arrives with Resend in a later phase; until then the
      // invite link is shown in the Staff page for the inviter to share.
      async sendInvitationEmail() {},
      organizationHooks: {
        // Enforce slug rules on the server, whichever client calls the API.
        async beforeCreateOrganization({ organization: org }) {
          const result = slugSchema.safeParse(org.slug);
          if (!result.success) {
            throw new APIError("BAD_REQUEST", { message: result.error.issues[0]?.message });
          }
        },
      },
    }),
    nextCookies(), // must stay last
  ],
});

export type Session = typeof auth.$Infer.Session;
export const githubEnabled = Boolean(github);
