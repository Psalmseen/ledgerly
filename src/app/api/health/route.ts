import { sql } from "drizzle-orm";
import { db } from "@/db";

// Liveness + database check, used by uptime monitors and the deploy smoke test.
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ status: "ok", db: "up" });
  } catch {
    return Response.json({ status: "error", db: "down" }, { status: 503 });
  }
}
