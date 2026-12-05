import { transaction } from "@/lib/server/db";
import { currentAdmin } from "@/lib/server/admin";
import { jsonError, jsonOk, readJsonLimited } from "@/lib/server/http";
import { hasTrustedOrigin } from "@/lib/server/origin";

export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ reportId: string }> }) {
  if (!hasTrustedOrigin(request)) return jsonError(403, "UNTRUSTED_ORIGIN", "This request could not be verified.");
  const admin = await currentAdmin("moderator");
  if (!admin) return jsonError(403, "FORBIDDEN", "You do not have permission to update moderation cases.");
  const { reportId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(reportId)) return jsonError(400, "INVALID_REPORT", "The report reference is invalid.");
  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) return jsonError(415, "UNSUPPORTED_MEDIA_TYPE", "Submit the request as JSON.");
  const parsed = await readJsonLimited<{ status?: unknown; resolutionNote?: unknown }>(request, 4096);
  if (!parsed.ok) return parsed.tooLarge
    ? jsonError(413, "REQUEST_TOO_LARGE", "The request is too large.")
    : jsonError(400, "INVALID_JSON", "Please submit a valid request.");
  const { status, resolutionNote } = parsed.value;
  if (!["in_review", "resolved", "rejected"].includes(String(status))) {
    return jsonError(400, "INVALID_STATUS", "Choose in_review, resolved or rejected.");
  }
  if (resolutionNote !== undefined && (typeof resolutionNote !== "string" || resolutionNote.trim().length > 1000)) {
    return jsonError(400, "INVALID_NOTE", "The resolution note must be 1,000 characters or fewer.");
  }
  if ((status === "resolved" || status === "rejected") && (typeof resolutionNote !== "string" || resolutionNote.trim().length < 10)) {
    return jsonError(400, "RESOLUTION_REQUIRED", "Provide a resolution note of at least 10 characters.");
  }

  try {
    const report = await transaction(async client => {
      const updated = await client.query(
        `UPDATE member_report
            SET status = $2,
                reviewed_at = CASE WHEN $2 IN ('resolved', 'rejected') THEN now() ELSE NULL END,
                reviewed_by = $3,
                resolution_note = CASE WHEN $2 IN ('resolved', 'rejected') THEN $4 ELSE NULL END
          WHERE id = $1 AND status IN ('open', 'in_review')
          RETURNING id, category, status, reviewed_at, resolution_note`,
        [reportId, status, admin.user.id, typeof resolutionNote === "string" ? resolutionNote.trim() : null],
      );
      if (!updated.rows[0]) return null;
      const action = status === "resolved" ? "report_resolved" : status === "rejected" ? "report_rejected" : "report_status_changed";
      await client.query(
        "INSERT INTO admin_audit_event(actor_user_id, action, resource_type, resource_id, metadata) VALUES ($1, $2, 'member_report', $3, $4)",
        [admin.user.id, action, reportId, { status }],
      );
      return updated.rows[0];
    });
    if (!report) return jsonError(404, "REPORT_NOT_ACTIONABLE", "The report was not found or has already been closed.");
    return jsonOk({ report });
  } catch {
    return jsonError(503, "MODERATION_UNAVAILABLE", "The case could not be updated. Please try again.");
  }
}
