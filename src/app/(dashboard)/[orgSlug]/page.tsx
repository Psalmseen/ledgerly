import { Suspense } from "react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireMembership } from "@/lib/session";

const upcoming = [
  { title: "Revenue this month", body: "Arrives with invoices and payments." },
  { title: "Outstanding invoices", body: "Arrives with invoices and payments." },
  { title: "Orders by status", body: "Arrives with orders." },
  { title: "Low-stock products", body: "Arrives with products and inventory." },
];

async function Greeting({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const { user, org } = await requireMembership(orgSlug);
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{org.name}</h1>
      <p className="text-muted-foreground">Welcome back, {user.name.split(" ")[0]}.</p>
    </div>
  );
}

export default function Page({ params }: PageProps<"/[orgSlug]">) {
  return (
    <>
      <Suspense fallback={<div className="h-14" />}>
        <Greeting params={params} />
      </Suspense>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {upcoming.map((k) => (
          <Card key={k.title}>
            <CardHeader>
              <CardDescription>{k.title}</CardDescription>
              <CardTitle className="text-muted-foreground text-2xl">—</CardTitle>
              <p className="text-muted-foreground text-xs">{k.body}</p>
            </CardHeader>
          </Card>
        ))}
      </div>
    </>
  );
}
