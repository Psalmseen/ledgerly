"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function UserMenu({ name, role }: { name: string; role: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex items-center gap-3">
      <div className="hidden text-right text-sm leading-tight sm:block">
        <div className="font-medium">{name}</div>
        <div className="text-muted-foreground text-xs capitalize">{role}</div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Sign out"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            await authClient.signOut();
            router.push("/sign-in");
            router.refresh();
          })
        }
      >
        <LogOut />
      </Button>
    </div>
  );
}
