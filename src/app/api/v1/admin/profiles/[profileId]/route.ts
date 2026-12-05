import { transaction } from "@/lib/server/db";
import { currentAdmin } from "@/lib/server/admin";
import { jsonError, jsonOk, readJsonLimited } from "@/lib/server/http";
import { hasTrustedOrigin } from "@/lib/server/origin";
export const runtime = "nodejs";
export async function PATCH(request:Request,context:{params:Promise<{profileId:string}>}){
  if(!hasTrustedOrigin(request))return jsonError(403,"UNTRUSTED_ORIGIN","This request could not be verified.");
  const admin=await currentAdmin("moderator");
  if(!admin)return jsonError(403,"FORBIDDEN","You do not have permission to review member profiles.");
  const {profileId}=await context.params;
  if(!/^[0-9a-f-]{36}$/i.test(profileId))return jsonError(400,"INVALID_PROFILE","The profile reference is invalid.");
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return jsonError(415,"UNSUPPORTED_MEDIA_TYPE","Submit the request as JSON.");
  const parsed=await readJsonLimited<{decision?:unknown;note?:unknown}>(request,2048);
  if(!parsed.ok)return jsonError(parsed.tooLarge?413:400,parsed.tooLarge?"REQUEST_TOO_LARGE":"INVALID_JSON","Submit a valid review decision.");
  const {decision,note}=parsed.value;
  if(!["approve","changes_requested"].includes(String(decision)))return jsonError(400,"INVALID_DECISION","Choose approve or changes_requested.");
  if(typeof note!=="string"||note.trim().length<10||note.trim().length>1000)return jsonError(400,"REVIEW_NOTE_REQUIRED","Provide a review note of 10 to 1,000 characters.");
  try{
    const result=await transaction(async client=>{
      const updated=await client.query(
        \`UPDATE member_profile SET lifecycle_state=CASE WHEN $2='approve' THEN 'active' ELSE 'incomplete' END,
          reviewed_at=now(),reviewed_by=$3,review_note=$4,updated_at=now()
         WHERE id=$1 AND lifecycle_state='under_review' AND EXISTS (SELECT 1 FROM app_user u WHERE u.id=member_profile.user_id AND u.status='active')
         RETURNING id,user_id,lifecycle_state,reviewed_at,review_note\`,
        [profileId,decision,admin.user.id,note.trim()],
      );
      if(!updated.rows[0])return null;
      await client.query(
        "INSERT INTO profile_review_event(profile_id,actor_user_id,action,note) VALUES($1,$2,$3,$4)",
        [profileId,admin.user.id,decision==="approve"?"approved":"changes_requested",note.trim()],
      );
      await client.query(
        "INSERT INTO admin_audit_event(actor_user_id,action,resource_type,resource_id,metadata) VALUES($1,'report_status_changed','member_profile',$2,$3)",
        [admin.user.id,profileId,{decision}],
      );
      return updated.rows[0];
    });
    if(!result)return jsonError(404,"PROFILE_NOT_REVIEWABLE","The profile is no longer awaiting review.");
    return jsonOk({profile:result,message:decision==="approve"?"Profile approved.":"Changes requested from the member."});
  }catch{return jsonError(503,"PROFILE_REVIEW_UNAVAILABLE","The profile review could not be saved.");}
}
