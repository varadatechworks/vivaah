import { transaction } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { hasTrustedOrigin } from "@/lib/server/origin";
import { jsonError, jsonOk } from "@/lib/server/http";
export const runtime = "nodejs";
export async function POST(request:Request){
  if(!hasTrustedOrigin(request))return jsonError(403,"UNTRUSTED_ORIGIN","This request could not be verified.");
  const user=await currentUser();
  if(!user)return jsonError(401,"UNAUTHENTICATED","Please sign in to submit your profile.");
  try{
    const result=await transaction(async client=>{
      const selected=await client.query<{
        id:string;display_name:string;date_of_birth:Date|null;city:string|null;lifecycle_state:string;
      }>(
        "SELECT id,display_name,date_of_birth,city,lifecycle_state FROM member_profile WHERE user_id=$1 FOR UPDATE",
        [user.id],
      );
      const profile=selected.rows[0];
      if(!profile)return {status:"missing" as const};
      if(profile.lifecycle_state==="under_review")return {status:"pending" as const,profileId:profile.id};
      if(profile.lifecycle_state==="active")return {status:"active" as const,profileId:profile.id};
      if(!["draft","incomplete"].includes(profile.lifecycle_state))return {status:"not_editable" as const};
      if(!profile.display_name?.trim()||!profile.date_of_birth||!profile.city?.trim())return {status:"incomplete" as const};
      const validAge=await client.query(
        "SELECT $1::date <= (current_date - interval '18 years') AS eligible",
        [profile.date_of_birth],
      );
      if(!validAge.rows[0]?.eligible)return {status:"underage" as const};
      await client.query(
        "UPDATE member_profile SET lifecycle_state='under_review',submitted_at=now(),reviewed_at=NULL,reviewed_by=NULL,review_note=NULL,updated_at=now() WHERE id=$1",
        [profile.id],
      );
      await client.query(
        "INSERT INTO profile_review_event(profile_id,actor_user_id,action) VALUES($1,$2,'submitted')",
        [profile.id,user.id],
      );
      return {status:"submitted" as const,profileId:profile.id};
    });
    if(result.status==="missing")return jsonError(404,"PROFILE_NOT_FOUND","Create your profile before submitting it.");
    if(result.status==="pending")return jsonOk({status:"under_review",message:"Your profile is already awaiting review."});
    if(result.status==="active")return jsonOk({status:"active",message:"Your profile is already approved."});
    if(result.status==="not_editable")return jsonError(409,"PROFILE_NOT_SUBMITTABLE","This profile cannot be submitted in its current state.");
    if(result.status==="incomplete")return jsonError(400,"PROFILE_INCOMPLETE","Add your display name, date of birth and city before submitting.");
    if(result.status==="underage")return jsonError(403,"AGE_REQUIREMENT_NOT_MET","Vivaah is available only to adults aged 18 or older.");
    return jsonOk({status:"under_review",message:"Your profile has been submitted for review."},202);
  }catch{return jsonError(503,"PROFILE_SUBMISSION_FAILED","Your profile could not be submitted. Please try again.");}
}
