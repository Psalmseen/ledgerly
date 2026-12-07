import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthForm } from "@/features/auth/components/auth-form";
import { githubEnabled } from "@/lib/auth";

export const metadata: Metadata = { title: "Create account · Ledgerly" };

export default function Page() {
  return (
    <Suspense>
      <AuthForm mode="sign-up" githubEnabled={githubEnabled} />
    </Suspense>
  );
}
