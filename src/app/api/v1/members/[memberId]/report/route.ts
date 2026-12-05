import { query } from "@/lib/server/db";
import { jsonError, jsonOk, readJsonLimited } from "@/lib/server/http";
import { hasTrustedOrigin } from "@/lib/server/origin";
import { currentUser } from "@/lib/server/session";

export const runtime = "nodejs";
const CATEGORIES = new Set(["fake_profile", "harassment", "fraud", "safety_concern", "other"]);

export async function POST(request: Request, context: { params: Promise<{ memberId: string }> }) {
  if (!hasTrustedOrigin(request)) return jsonError(403, "UNTRUSTED_ORIGIN", "This request could not be verified.");
  const viewer = await currentUser();
  if (!viewer) return jsonError(401, "UNAUTHENTICATED", "Please sign in to report a member.");
  const { memberId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(memberId) || memberId === viewer.id) {
    return jsonError(400, "INVALID_MEMBER", "The member reference is invalid.");
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return jsonError(415, "UNSUPPORTED_MEDIA_TYPE", "Submit the request as JSON.");
  const parsed = await readJsonLimited<{ category?: unknown; description?: unknown }>(request, 4096);
  if (!parsed.ok) return jsonError(parsed.tooLarge ? 413 : 400, parsed.tooLarge ? "REQUEST_TOO_LARGE" : "INVALID_JSON", "Submit a valid member report.");
  const body = parsed.value;
  if (typeof body.category !== "string" || !CATEGORIES.has(body.category)) {
    return jsonError(400, "INVALID_CATEGORY", "Choose a supported report category.");
  }
  if (typeof body.description !== "string" || body.description.trim().length < 10 || body.description.trim().length > 2000) {
    return jsonError(400, "INVALID_DESCRIPTION", "Please provide 10 to 2,000 characters describing the concern.");
  }

  try {
    const recent = await query<{ count: number }>(
      `SELECT count(*)::int AS count FROM member_report
        WHERE reporter_user_id = $1 AND created_at > now() - interval '24 hours'`,
      [viewer.id],
    );
    if ((recent.rows[0]?.count ?? 0) >= 5) {
      return jsonError(429, "REPORT_RATE_LIMITED", "You have reached the daily report limit. Please contact support for urgent safety concerns.");
    }
    const result = await query(
      `INSERT INTO member_report(reporter_user_id, reported_user_id, category, description)
       SELECT $1, id, $3, $4 FROM app_user WHERE id = $2 AND status = 'active'
       RETURNING id, category, status, created_at`,
      [viewer.id, memberId, body.category, body.description.trim()],
    );
    if (!result.rowCount) return jsonError(404, "MEMBER_NOT_FOUND", "This member is not available.");
    return jsonOk({ report: result.rows[0], message: "Your report has been submitted for review." }, 201);
  } catch {
    return jsonError(503, "REPORT_UNAVAILABLE", "Your report could not be submitted. Please try again.");
  }
}
