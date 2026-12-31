export const maxDuration=300;
import {getVercelIdentityToken} from "@/lib/judah-search-console";
import type {NextRequest} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {blogReply} from "@/lib/blog-manager";
import {runJudahBlogSchedule} from "@/lib/judah-blog-scheduler";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 // Cron is never callable without both explicit approval and a strong secret.
 if(process.env.JUDAH_BLOG_AUTOMATION_ENABLED!=="true"||!process.env.CRON_SECRET||process.env.CRON_SECRET.length<32)
  return blogReply({error:"Automation not active"},503);
 const auth=req.headers.get("authorization")||"";
 const expected="Bearer "+process.env.CRON_SECRET;
 if(auth.length!==expected.length||!timingSafeEqual(Buffer.from(auth),Buffer.from(expected)))
  return blogReply({error:"Unauthorised"},401);
 try{return blogReply({ok:true,...await runJudahBlogSchedule(getVercelIdentityToken(req.headers),true)})}
 catch{return blogReply({error:"Scheduling run failed; check server logs"},503)}
}
