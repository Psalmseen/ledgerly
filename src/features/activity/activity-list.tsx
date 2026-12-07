import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Item = {
  id: string;
  summary: string;
  createdAt: Date;
  actorName: string | null;
  diff: Record<string, { from: unknown; to: unknown }> | null;
};

const show = (v: unknown) =>
  v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? "updated" : String(v);

export function ActivityList({ items }: { items: Item[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">No activity yet.</p>
        ) : (
          <ol className="space-y-4">
            {items.map((a) => (
              <li key={a.id} className="text-sm">
                <div>
                  <span className="font-medium">{a.actorName ?? "Someone"}</span>{" "}
                  <span className="text-muted-foreground">
                    · {a.createdAt.toLocaleString("en-GB")}
                  </span>
                </div>
                <div>{a.summary}</div>
                {a.diff && (
                  <ul className="text-muted-foreground mt-1 text-xs">
                    {Object.entries(a.diff).map(([field, { from, to }]) => (
                      <li key={field}>
                        {field}: {show(from)} → {show(to)}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
