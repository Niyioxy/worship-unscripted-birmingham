import {blogDb} from "@/lib/blog-manager";

export type BlogDraft={title:string;slug:string;excerpt:string;body:string};
export type DraftJob={id:number;topic:string;tone:string;length:"short"|"medium"|"long";draft_due_at:string};
const SYSTEM=`You are JUDAH, editorial writing assistant for Worship Unscripted Birmingham, an independent, Christ-centred, interdenominational worship initiative in Birmingham, UK. Write original, thoughtful, natural British English about worship, prayer, Scripture, musical participation, unity and fellowship. It is NOT a new church. The first gathering's date, venue and registration are not confirmed. Never invent events, attendance, testimonies, names, guest speakers, Bible quotations, partners or venue bookings. Use Scripture references cautiously and avoid making unsupported claims. Return a JSON object with exactly title, slug, excerpt and body. Body is plain text, with optional ## headings, no HTML or markdown links. The article needs human editorial review before publication.`;
function clean(v:unknown,max:number){return typeof v==="string"?v.trim().slice(0,max):""}
function validSlug(s:string){return s.length>=3 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)}
function slugify(title:string){return title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 -]/g,"").trim().replace(/\s+/g,"-").replace(/-+/g,"-").slice(0,110).replace(/-$/,"")}
export async function generateScheduledBlogDraft(job:DraftJob):Promise<BlogDraft>{
 const key=process.env.BLOG_OPENAI_API_KEY;
 if(!key)throw Error("OpenAI API is not configured");
 const target=job.length==="short"?300:job.length==="long"?800:500;
 const response=await fetch("https://api.openai.com/v1/responses",{
  method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
  body:JSON.stringify({
   model:process.env.BLOG_AI_MODEL||"gpt-4.1-mini",store:false,
   max_output_tokens:3000,
   instructions:SYSTEM,
   input:`Write an original article suitable for the Worship Unscripted Birmingham blog. Topic: ${job.topic}. Tone: ${job.tone}. Approximate length: ${target} words. Use two or three relevant ## subheadings and a meaningful conclusion. Title max 180 characters, excerpt 120-160 characters, slug lowercase hyphens max 120, body max 18000 characters. Do not include external event claims. Return only valid JSON.`
  }),signal:AbortSignal.timeout(45000),cache:"no-store"
 });
 if(!response.ok)throw Error("AI generation failed (HTTP "+response.status+")");
 const p=await response.json() as {output?:Array<{content?:Array<{type?:string;text?:string}>}>};
 const value=(p.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==="output_text").map(x=>x.text||"").join("\n").trim();
 let o:Record<string,unknown>;
 try{o=JSON.parse(value.replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""))}catch{throw Error("AI returned invalid article JSON")}
 const title=clean(o.title,180),excerpt=clean(o.excerpt,300),body=clean(o.body,18000);
 const proposal=clean(o.slug,120);
 const slug=validSlug(proposal)?proposal:slugify(title);
 if(!title||!excerpt||body.length<100||!validSlug(slug))throw Error("AI article is missing required fields");
 return {title,slug,excerpt,body};
}
const TOPICS = [
 "Why sincere worship matters beyond musical performance",
 "How prayer and Scripture shape meaningful Christian worship",
 "Worship beyond denominations: unity without losing identity",
 "The role of fellowship in a growing worship community",
 "What it means to worship in spirit and truth",
 "Serving with humility in a worship ministry",
 "The place of gratitude in everyday Christian worship",
 "Why preparing well and remaining Spirit-led belong together",
 "Encouraging new worshippers to participate without pressure",
 "Christian worship as a response to God's character",
 "Listening and making room for others in worship",
 "How musicians can serve a congregation rather than perform",
 "Building Christian friendships across cultures and traditions",
 "The connection between worship and everyday obedience",
 "Worship through life's difficult seasons",
 "A biblical reflection on prayer, singing and community"
];
async function planUpcomingTopics(){
 if(process.env.JUDAH_BLOG_AUTOPLAN_ENABLED!=="true")return 0;
 const db=blogDb();
 // Schedule two future writing slots per week (Tuesday and Friday at 08:00 UTC).
 // Automatic topic planning is idempotent and does not publish articles.
 let added=0;
 for(const [n,day] of [2,5].entries()){
  const now=new Date(),due=new Date(now);
  due.setUTCHours(8,0,0,0);
  const desired=[2,5][n];
  let offset=(desired-due.getUTCDay()+7)%7;
  if(offset===0&&due.getTime()<=now.getTime())offset=7;
  due.setUTCDate(due.getUTCDate()+offset);
  const index=Math.floor(due.getTime()/(7*86400000))*2+n;
  const topic=TOPICS[((index%TOPICS.length)+TOPICS.length)%TOPICS.length];
  const r=await db.query(`INSERT INTO public.wu_blog_schedule(topic,tone,length,draft_due_at)
    SELECT $1,'Warm and reflective','medium',$2::timestamptz
    WHERE NOT EXISTS(SELECT 1 FROM public.wu_blog_schedule WHERE draft_due_at=$2::timestamptz AND topic=$1)
    ON CONFLICT (topic,draft_due_at) DO NOTHING RETURNING id`,[topic,due.toISOString()]);
  added+=r.rowCount||0;
 }
 return added;
}
export async function runJudahBlogSchedule(){
 const db=blogDb();
 const planned=await planUpcomingTopics();
 // Publish only human-reviewed posts with an explicit approved scheduling timestamp.
 const published=await db.query(`UPDATE public.wu_blog_posts SET
   status='published',published_at=COALESCE(published_at,now()),scheduled_publish_at=NULL,scheduled_approved_at=NULL,updated_at=now()
   WHERE id IN (SELECT id FROM public.wu_blog_posts WHERE status='draft'
     AND scheduled_publish_at IS NOT NULL AND scheduled_approved_at IS NOT NULL
     AND scheduled_publish_at<=now() ORDER BY scheduled_publish_at ASC LIMIT 10 FOR UPDATE SKIP LOCKED)
   RETURNING id`);
 // Claim at most two due writing jobs; retry a stale lease once if earlier invocation crashed.
 const claim=await db.query(`UPDATE public.wu_blog_schedule SET state='processing',attempts=attempts+1,started_at=now(),updated_at=now(),last_error=NULL
   WHERE id IN (SELECT id FROM public.wu_blog_schedule
     WHERE (state='planned' AND draft_due_at<=now()) OR
       (state='processing' AND started_at<now()-interval '15 minutes' AND attempts<2)
     ORDER BY draft_due_at ASC LIMIT 2 FOR UPDATE SKIP LOCKED)
   RETURNING id,topic,tone,length,draft_due_at`);
 let drafted=0,failed=0;
 for(const job of claim.rows as DraftJob[]){
  try{
   const article=await generateScheduledBlogDraft(job);
   // Idempotent: insert post in transaction with job row locked.
   const client=await db.connect();
   try{
    await client.query("BEGIN");
    const check=await client.query("SELECT state,post_id FROM public.wu_blog_schedule WHERE id=$1 FOR UPDATE",[job.id]);
    if(check.rows[0]?.state!=="processing"||check.rows[0]?.post_id){await client.query("ROLLBACK");continue}
    const slug=article.slug+"-"+job.id;
    const ins=await client.query(`INSERT INTO public.wu_blog_posts(slug,title,excerpt,body,status)
      VALUES($1,$2,$3,$4,'draft') RETURNING id`,[slug.slice(0,120),article.title,article.excerpt,article.body]);
    await client.query(`UPDATE public.wu_blog_schedule SET state='drafted',post_id=$2,updated_at=now(),last_error=NULL WHERE id=$1`,[job.id,ins.rows[0].id]);
    await client.query("COMMIT");drafted++;
   }catch(e){await client.query("ROLLBACK");throw e}finally{client.release()}
  }catch(e){
   failed++;
   const message=e instanceof Error?e.message.slice(0,180):"Generation failed";
   await db.query("UPDATE public.wu_blog_schedule SET state='failed',last_error=$2,updated_at=now() WHERE id=$1 AND state='processing'",[job.id,message]);
  }
 }
 return {planned,drafted,failed,published:published.rowCount||0};
}
