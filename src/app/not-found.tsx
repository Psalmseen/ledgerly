import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="m-auto flex max-w-md flex-col items-center gap-4 px-6 py-24 text-center">
      <p className="text-muted-foreground font-mono text-sm">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">We couldn&apos;t find that page</h1>
      <p className="text-muted-foreground">
        The link may be old, or the record belongs to a business you&apos;re not a member of.
      </p>
      <Link href="/dashboard" className={buttonVariants()}>
        Back to your dashboard
      </Link>
    </main>
  );
}
