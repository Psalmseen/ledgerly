import "server-only";
import { findMembership, type Membership } from "@/features/organizations/queries";
import type { ActionResult, ErrorCode } from "@/lib/safe-action";
import { getSession } from "@/lib/session";

/**
 * Helpers for the JSON API under /api/v1. Every response is either
 * `{ data, meta? }` or `{ error: { code, message, fields? } }`.
 */

const statusFor: Record<ErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  validation_failed: 422,
  conflict: 409,
  internal: 500,
};

export function apiError(
  code: ErrorCode,
  message: string,
  fields?: Record<string, string[] | undefined>,
) {
  return Response.json(
    { error: { code, message, ...(fields ? { fields } : {}) } },
    { status: statusFor[code] },
  );
}

export function apiData<T>(data: T, init?: { status?: number; meta?: Record<string, unknown> }) {
  return Response.json(init?.meta ? { data, meta: init.meta } : { data }, {
    status: init?.status ?? 200,
  });
}

/** Turns a server-action result into an API response. */
export function fromAction<T>(result: ActionResult<T>, status = 200) {
  if (result.ok) return apiData(result.data, { status });
  return apiError(result.code ?? "internal", result.error, result.fieldErrors);
}

/** Resolves the signed-in member of the org in the URL, or an error response. */
export async function apiMembership(
  orgSlug: string,
): Promise<{ membership: Membership; response?: never } | { response: Response }> {
  const session = await getSession();
  if (!session) return { response: apiError("unauthorized", "Sign in to use the API.") };
  const membership = await findMembership(session.user.id, orgSlug);
  if (!membership) return { response: apiError("not_found", "Organization not found.") };
  return { membership };
}

/** Reads a JSON body; a malformed one becomes a 422 rather than a crash. */
export async function readJson(req: Request): Promise<Record<string, unknown> | Response> {
  try {
    const body: unknown = await req.json();
    if (body && typeof body === "object" && !Array.isArray(body)) {
      return body as Record<string, unknown>;
    }
  } catch {
    // fall through
  }
  return apiError("validation_failed", "Send a JSON object in the request body.");
}

/** URLSearchParams as the plain object `parseListParams` expects. */
export function searchObject(req: Request) {
  return Object.fromEntries(new URL(req.url).searchParams);
}

export function pageMeta(page: number, pageSize: number, total: number) {
  return { page, pageSize, total, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}
