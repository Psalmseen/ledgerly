import Link from "next/link";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16">
      <Link href="/" className="text-sm font-semibold tracking-wide uppercase">
        Ledgerly
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
