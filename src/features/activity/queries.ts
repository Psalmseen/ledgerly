import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { activityLog, user } from "@/db/schema";

export async function listEntityActivity(
  organizationId: string,
  entityType: string,
  entityId: string,
  limit = 20,
) {
  return db
    .select({
      id: activityLog.id,
      summary: activityLog.summary,
      action: activityLog.action,
      diff: activityLog.diff,
      createdAt: activityLog.createdAt,
      actorName: user.name,
    })
    .from(activityLog)
    .leftJoin(user, eq(activityLog.actorId, user.id))
    .where(
      and(
        eq(activityLog.organizationId, organizationId),
        eq(activityLog.entityType, entityType),
        eq(activityLog.entityId, entityId),
      ),
    )
    .orderBy(desc(activityLog.createdAt))
    .limit(limit);
}
