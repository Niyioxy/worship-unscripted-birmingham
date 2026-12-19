import type {NextRequest} from "next/server";
import {blogBlocked,blogDb,blogReply,blogSetupStatus} from "@/lib/blog-manager";
import {autonomyEnabled} from "@/lib/judah-v5-autonomy";

export const runtime="nodejs";
export const dynamic="force-dynamic";

// Read-only preflight: deliberately returns no secrets, connection strings, post content or identifiers.
export async function GET(req:NextRequest){
 const blocked=blogBlocked(req);if(blocked)return blocked;
 const setup=blogSetupStatus();
 const checks={
  cms:setup.cms==="enabled",
  databaseConfigured:setup.database==="ready",
  editorSession:setup.sessionSecret==="ready"&&setup.passwordHash==="ready",
  openaiConfigured:Boolean(process.env.BLOG_OPENAI_API_KEY),
  cronSecretStrong:(process.env.CRON_SECRET||"").length>=32,
  autoDraftsEnabled:process.env.JUDAH_BLOG_AUTOMATION_ENABLED==="true",
  autoTopicPlanningEnabled:process.env.JUDAH_BLOG_AUTOPLAN_ENABLED==="true",
  automaticPublishingEnabled:autonomyEnabled(),
  v5PublicationActivationSet:process.env.JUDAH_V5_AUTO_PUBLISH_ENABLED==="true",
  googleSearchConsoleSyncEnabled:process.env.JUDAH_GSC_SYNC_ENABLED==="true"
 };
 let database={connected:false,v4MigrationReady:false,v5MigrationReady:false,pendingApprovedPosts:0,overdueApprovedPosts:0,plannedJobs:0,failedJobs:0,v5EligibleDrafts:0,v5HeldDrafts:0};
 let databaseError:string|null=null;
 try{
  const db=blogDb();
  const schema=await db.query("SELECT COUNT(*)::int AS count FROM information_schema.columns WHERE table_schema='public' AND table_name='wu_blog_schedule' AND column_name IN ('editorial_report','review_status','reviewed_at','revision_count')");
  database.connected=true;
  database.v4MigrationReady=Number(schema.rows[0]?.count)===4;
  const v5schema=await db.query("SELECT COUNT(*)::int AS count FROM information_schema.columns WHERE table_schema='public' AND table_name='wu_blog_schedule' AND column_name IN ('auto_publish_eligible','auto_publish_audit','auto_publish_eligible_at','auto_publish_content_hash')");
  database.v5MigrationReady=Number(v5schema.rows[0]?.count)===4;
  if(database.v5MigrationReady){
   const stats=await db.query(`SELECT
    count(*) FILTER (WHERE auto_publish_eligible=TRUE AND state='drafted')::int AS eligible,
    count(*) FILTER (WHERE auto_publish_eligible=FALSE AND auto_publish_audit IS NOT NULL AND state='drafted')::int AS held
    FROM public.wu_blog_schedule`);
   database.v5EligibleDrafts=Number(stats.rows[0]?.eligible||0);
   database.v5HeldDrafts=Number(stats.rows[0]?.held||0);
  }

  const queue=await db.query(`SELECT
    count(*) FILTER (WHERE status='draft' AND scheduled_publish_at IS NOT NULL AND scheduled_approved_at IS NOT NULL)::int AS pending,
    count(*) FILTER (WHERE status='draft' AND scheduled_publish_at<=now() AND scheduled_approved_at IS NOT NULL)::int AS overdue
    FROM public.wu_blog_posts`);
  database.pendingApprovedPosts=Number(queue.rows[0]?.pending||0);
  database.overdueApprovedPosts=Number(queue.rows[0]?.overdue||0);
  const jobs=await db.query(`SELECT
    count(*) FILTER (WHERE state='planned')::int AS planned,
    count(*) FILTER (WHERE state='failed')::int AS failed
    FROM public.wu_blog_schedule`);
  database.plannedJobs=Number(jobs.rows[0]?.planned||0);
  database.failedJobs=Number(jobs.rows[0]?.failed||0);
 }catch{
  databaseError="Read-only database checks failed. Verify schema and database permissions.";
 }
 const blockers:string[]=[];
 if(!checks.cms)blockers.push("Blog CMS is not enabled.");
 if(!checks.databaseConfigured||!database.connected)blockers.push("Production database connection is not verified.");
 if(!checks.editorSession)blockers.push("Blog editor authentication configuration is incomplete.");
 if(!checks.openaiConfigured)blockers.push("OpenAI writing credential is missing.");
 if(!checks.cronSecretStrong)blockers.push("CRON_SECRET must contain at least 32 characters.");
 if(!database.v4MigrationReady)blockers.push("JUDAH v4 migration 016 is not verified.");
 if(!database.v5MigrationReady)blockers.push("JUDAH v5 migration 017 is not verified.");
 if(checks.automaticPublishingEnabled)blockers.push("Automatic publishing is enabled; both v5 publishing switches must remain disabled until separate authorisation.");
 if(database.pendingApprovedPosts>0)blockers.push("Approved scheduled posts exist; inspect publication queue before launch.");
 return blogReply({
  environment:process.env.VERCEL_ENV||"local",mode:checks.automaticPublishingEnabled?"publishing_enabled":"draft_only",
  draftOnlyReady:blockers.length===0,checks,database,databaseError,blockers,
  checkedAt:new Date().toISOString(),
  note:"Read-only configuration and queue snapshot. AI and source checks do not guarantee theological correctness. Autonomous publishing remains disabled unless both activation switches are true."
 });
}
