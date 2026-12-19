import {getVercelIdentityToken} from "@/lib/judah-search-console";
import {searchConsoleConfigured} from "@/lib/judah-search-console";
import type {NextRequest} from "next/server";
import {blogBlocked,blogDb,blogReply,clean} from "@/lib/blog-manager";
import {runJudahBlogSchedule} from "@/lib/judah-blog-scheduler";
export const runtime="nodejs";
export const dynamic="force-dynamic";

function futureDate(value:unknown){
 if(typeof value!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(value))return null;
 const date=new Date(value);
 if(!Number.isFinite(date.getTime()))return null;
 return date;
}
export async function GET(req:NextRequest){
 const blocked=blogBlocked(req);if(blocked)return blocked;
 try{
  const db=blogDb();
  const v4Columns=await db.query("SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND table_name='wu_blog_schedule' AND column_name IN ('editorial_report','review_status','reviewed_at','revision_count')");
  const v4Ready=Number(v4Columns.rows[0]?.n)===4;
  const v5Columns=await db.query("SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND table_name='wu_blog_schedule' AND column_name IN ('auto_publish_eligible','auto_publish_audit','auto_publish_eligible_at','auto_publish_content_hash')");
  const v5Ready=Number(v5Columns.rows[0]?.n)===4;
  const rows=await db.query(`SELECT s.id,s.topic,s.tone,s.length,s.draft_due_at,s.state,s.post_id,s.attempts,s.last_error,s.primary_keyword,s.supporting_keywords,s.search_intent,s.seo_rationale,s.seo_source,
    ${v4Ready?"s.review_status,s.editorial_report,s.reviewed_at,s.revision_count,":""}
    ${v5Ready?"s.auto_publish_eligible,s.auto_publish_audit,s.auto_publish_eligible_at,":""}
    p.title AS post_title,p.slug AS post_slug
    FROM public.wu_blog_schedule s LEFT JOIN public.wu_blog_posts p ON p.id=s.post_id
    ORDER BY s.draft_due_at DESC LIMIT 100`);
  const searchSignals=await db.query("SELECT query,clicks,impressions,period_start,period_end FROM public.wu_blog_search_queries ORDER BY impressions DESC LIMIT 15");
  const pending=await db.query(`SELECT id,title,slug,status,scheduled_publish_at,scheduled_approved_at
    FROM public.wu_blog_posts WHERE scheduled_publish_at IS NOT NULL ORDER BY scheduled_publish_at ASC LIMIT 100`);
  return blogReply({ok:true,items:rows.rows,publishing:pending.rows,searchSignals:searchSignals.rows,v4Ready,v5Ready,
    autoPublishingActive:process.env.JUDAH_AUTO_PUBLISH_ENABLED==="true"&&process.env.JUDAH_V5_AUTO_PUBLISH_ENABLED==="true",
    automationConfigured:process.env.JUDAH_BLOG_AUTOMATION_ENABLED==="true"&&Boolean(process.env.CRON_SECRET)&&Boolean(process.env.BLOG_OPENAI_API_KEY),
    autoplanEnabled:process.env.JUDAH_BLOG_AUTOPLAN_ENABLED==="true",
    searchConsoleConnected:process.env.JUDAH_GSC_SYNC_ENABLED==="true"&&searchConsoleConfigured()});
 }catch{return blogReply({error:"JUDAH calendar unavailable. Ensure migrations 013–016 are applied in the selected Preview Neon database."},503)}
}
export async function POST(req:NextRequest){
 const blocked=blogBlocked(req,true);if(blocked)return blocked;
 const raw=await req.text();if(raw.length>4000)return blogReply({error:"Request too large"},413);
 let obj:unknown;try{obj=JSON.parse(raw)}catch{return blogReply({error:"Invalid request"},400)}
 if(!obj||typeof obj!=="object"||Array.isArray(obj))return blogReply({error:"Invalid request"},400);
 const b=obj as Record<string,unknown>;
 const action=clean(b.action,30),id=Number(b.id);
 try{
  const db=blogDb();
  if(action==="plan"){
   const topic=clean(b.topic,500),tone=clean(b.tone,80)||"Warm and reflective",length=clean(b.length,15)||"medium";
   const date=futureDate(b.dueAt);
   if(topic.length<8||topic.length>500||!["short","medium","long"].includes(length)||!date||date.getTime()<Date.now()-60000||date.getTime()>Date.now()+365*86400000)return blogReply({error:"Enter a topic and a writing date within the next year"},400);
   const r=await db.query(`INSERT INTO public.wu_blog_schedule(topic,tone,length,draft_due_at)
      VALUES($1,$2,$3,$4) RETURNING id`,[topic,tone,length,date.toISOString()]);
   return blogReply({ok:true,id:r.rows[0].id});
  }
  if(action==="run"){
   if(process.env.JUDAH_BLOG_AUTOMATION_ENABLED!=="true")return blogReply({error:"Enable JUDAH_BLOG_AUTOMATION_ENABLED after testing migration 013."},503);
   const result=await runJudahBlogSchedule(getVercelIdentityToken(req.headers));
   return blogReply({ok:true,...result});
  }
  if(!Number.isSafeInteger(id)||id<=0)return blogReply({error:"Invalid ID"},400);
  if(action==="cancel"){
   const r=await db.query("UPDATE public.wu_blog_schedule SET state='cancelled',updated_at=now() WHERE id=$1 AND state IN ('planned','failed') RETURNING id",[id]);
   return r.rowCount?blogReply({ok:true}):blogReply({error:"Job cannot be cancelled in its current state"},409);
  }
  if(action==="retry"){
   const r=await db.query("UPDATE public.wu_blog_schedule SET state='planned',attempts=0,last_error=NULL,draft_due_at=now(),updated_at=now() WHERE id=$1 AND state='failed' RETURNING id",[id]);
   return r.rowCount?blogReply({ok:true}):blogReply({error:"Only failed jobs can be retried"},409);
  }
  if(action==="approvePublish"){
   const date=futureDate(b.publishAt);
   if(!date||date.getTime()<Date.now()+3600000||date.getTime()>Date.now()+365*86400000)
    return blogReply({error:"Choose a publication date at least one hour ahead and within the next year"},400);
   const r=await db.query(`UPDATE public.wu_blog_posts SET scheduled_publish_at=$2,
      scheduled_approved_at=now(),updated_at=now() WHERE id=$1 AND status='draft' AND length(body)>=100
      AND length(title)>0 AND length(excerpt)>0 RETURNING id`,[id,date.toISOString()]);
   return r.rowCount?blogReply({ok:true}):blogReply({error:"Only complete, human-reviewed drafts can be scheduled"},409);
  }
  if(action==="removePublish"){
   const r=await db.query(`UPDATE public.wu_blog_posts SET scheduled_publish_at=NULL,
     scheduled_approved_at=NULL,updated_at=now() WHERE id=$1 AND status='draft' RETURNING id`,[id]);
   return r.rowCount?blogReply({ok:true}):blogReply({error:"Draft not found"},409);
  }
  return blogReply({error:"Unknown action"},400);
 }catch{return blogReply({error:"Unable to update schedule. Check migration 013."},503)}
}
