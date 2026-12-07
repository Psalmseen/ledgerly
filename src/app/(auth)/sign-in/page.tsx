import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/features/auth/components/auth-form";
import { githubEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in · Ledgerly" };

export default function Page() {
  return (
    <Suspense>
      <AuthForm mode="sign-in" githubEnabled={githubEnabled} />
    </Suspense>
  );
}
