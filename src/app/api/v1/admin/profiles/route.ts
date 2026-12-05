import { query } from "@/lib/server/db";
import { currentAdmin } from "@/lib/server/admin";
import { jsonError, jsonOk } from "@/lib/server/http";
export const runtime = "nodejs";
export async function GET(request:Request){
  const admin=await currentAdmin("moderator");
  if(!admin)return jsonError(403,"FORBIDDEN","You do not have permission to review member profiles.");
  const url=new URL(request.url);
  const limit=Math.min(50,Math.max(1,Number(url.searchParams.get("limit")||20)||20));
  const result=await query(
    \`SELECT p.id,p.user_id,p.display_name,date_part('year',age(current_date,p.date_of_birth))::int AS age,p.city,p.country_code,p.profession,p.education,p.submitted_at,
            u.email
       FROM member_profile p JOIN app_user u ON u.id=p.user_id
      WHERE p.lifecycle_state='under_review' AND u.status='active'
      ORDER BY p.submitted_at ASC,p.id ASC LIMIT $1\`,
    [limit],
  );
  await query(
    "INSERT INTO admin_audit_event(actor_user_id,action,resource_type,metadata) VALUES($1,'report_viewed','member_profile_review',$2)",
    [admin.user.id,{count:result.rows.length}],
  );
  return jsonOk({profiles:result.rows,limit});
}
