import { query } from "@/lib/server/db";
import { currentAdmin } from "@/lib/server/admin";
import { jsonError, jsonOk } from "@/lib/server/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const admin = await currentAdmin("moderator");
  if (!admin) return jsonError(403, "FORBIDDEN", "You do not have permission to access moderation cases.");
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "open";
  const allowed = new Set(["open", "in_review", "resolved", "rejected", "all"]);
  if (!allowed.has(status)) return jsonError(400, "INVALID_STATUS", "Choose a supported report status.");
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit") ?? 20) || 20));
  const cursor = url.searchParams.get("before");
  if (cursor && !/^[0-9a-f-]{36}$/i.test(cursor)) return jsonError(400, "INVALID_CURSOR", "The page cursor is invalid.");

  const result = await query(
    `SELECT r.id, r.category, r.description, r.status, r.created_at,
            r.reviewed_at, r.resolution_note,
            r.reporter_user_id, reporter.email AS reporter_email,
            r.reported_user_id, subject.email AS reported_email
       FROM member_report r
       JOIN app_user reporter ON reporter.id = r.reporter_user_id
       JOIN app_user subject ON subject.id = r.reported_user_id
      WHERE ($1 = 'all' OR r.status = $1)
        AND ($2::uuid IS NULL OR r.id < $2::uuid)
      ORDER BY r.created_at DESC, r.id DESC
      LIMIT $3`,
    [status, cursor, limit],
  );
  await query(
    "INSERT INTO admin_audit_event(actor_user_id, action, resource_type, metadata) VALUES ($1, 'report_viewed', 'member_report', $2)",
    [admin.user.id, { status, count: result.rows.length }],
  );
  return jsonOk({ reports: result.rows, nextCursor: result.rows.length === limit ? result.rows[result.rows.length - 1].id : null });
}
