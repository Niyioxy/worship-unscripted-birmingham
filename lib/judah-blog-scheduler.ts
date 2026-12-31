import {programmeBrief} from "./programme";
import {prepareCover,publishCovered} from "@/lib/judah-cover";
import {inspectEditorialDraft, type EditorialReport} from "@/lib/judah-v4-quality";
import {stripBlogHashes} from "@/lib/blog-text";
import {syncJudahSearchQueries} from "@/lib/judah-search-console";
import {JUDAH_EDITORIAL_KNOWLEDGE} from "@/lib/judah-editorial-knowledge";
import {blogDb} from "@/lib/blog-manager";
import {auditAutonomousDraft,autonomyEnabled,contentFingerprint,eligibleForAutomaticPublishing,type V5Audit} from "@/lib/judah-v5-autonomy";

export type BlogDraft={title:string;slug:string;excerpt:string;body:string};
export type DraftJob={id:number;topic:string;tone:string;length:"short"|"medium"|"long";draft_due_at:string;primary_keyword?:string|null;supporting_keywords?:string[];search_intent?:string|null;seo_rationale?:string|null};
const SYSTEM=`You are JUDAH, the editorial writing assistant for Worship Unscripted Birmingham, an emerging, independent, Christ-centred, interdenominational worship initiative in Birmingham, UK. Write original, thoughtful, readable British English for believers, worshippers and interested readers. The initiative is NOT a new church. Its first gathering's date, venue and registration are unconfirmed.

EDITORIAL STANDARD V2:
- Open with an engaging, specific question, observation or everyday challenge. Avoid stock phrases such as "Jesus introduces a profound concept" or "In today's world".
- When the topic centres on a Bible passage, explain who is speaking, to whom, and the passage's immediate historical and literary context before moving to application. Make the central text the foundation of the argument rather than a decorative reference.
- Never attribute Psalm 42 to David: its superscription identifies the sons of Korah. When using Jeremiah 29:11, explain its original setting among the Babylonian exiles, rather than presenting it as a guaranteed personally favourable outcome. Verify attributions and original audiences for other passages rather than assuming them.
- Distinguish what the biblical text explicitly says from theological interpretation or practical inference. Where a passage has significant, widely recognised interpretive differences, acknowledge them briefly and fairly; do not present a disputed reading as the only meaning. Do not invent original-language explanations.
- For biblical teaching articles, incorporate approximately two or three relevant supporting Scripture references, only when they genuinely illuminate the point. Check book, chapter and verse plausibility. Prefer references and accurate paraphrases; do not invent exact Bible quotations or imply a paraphrase is verbatim.
- Explain not just what a principle means but why it matters. Provide specific, realistic practical examples of worship, prayer, work, family, community or interdenominational fellowship. Do not invent stories about actual attendees.
- Write with warmth, clarity, thoughtful theological substance and an inviting, humble tone. Avoid generic devotional cliches, repeated claims about authenticity or unity, promotional filler, keyword stuffing and unsupported certainty.
- Honour differences in Christian tradition while remaining Christ-centred and grounded in Scripture. Avoid suggesting unity requires identical worship styles or dismissing local churches.
- ${programmeBrief}
- Finish with a meaningful reflection, thoughtful question or concrete practice the reader can try. Avoid generic summary-only conclusions.
- Include a clear, accurate article title; concise, useful SEO excerpt; and readable lowercase hyphenated slug. Use search phrases naturally, never claim unverified search volumes or rankings.
- Never invent events, dates, attendance, testimonies, names, guest speakers, miracle claims, partner endorsements, Bible quotations, bookings, or registration availability. Do not imply proposed gatherings have already happened.
- Return ONLY a JSON object with exactly title, slug, excerpt and body. Body is plain text with headings as standalone lines separated by blank lines. Never include # characters, hashtags, Markdown heading markers or HTML or markdown links. An independent sourced audit is required for autonomous eligibility; publication remains disabled until separately authorised.

VERIFIED MINISTRY KNOWLEDGE:
${JUDAH_EDITORIAL_KNOWLEDGE}`;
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
   input:`Write an original article suitable for the Worship Unscripted Birmingham blog. Topic: ${job.topic}. Primary target search phrase (use naturally, never stuff): ${job.primary_keyword||"none selected"}. Related phrases: ${(job.supporting_keywords||[]).join(", ")}. Reader search intent: ${job.search_intent||"informational"}. Editorial angle: ${job.seo_rationale||"Provide a genuinely useful response to the reader"}. Do not assert search volume or rankings. Tone: ${job.tone}. Approximate length: ${target} words. Use two or three helpful standalone subheadings without # symbols or Markdown markers when useful. Where Scripture is central, give accurate passage context, two or three relevant supporting references, a fair treatment of meaningful interpretive differences, and specific real-life application. End with a practical reflection or question rather than a generic recap. Make each paragraph add a distinct idea. Title max 180 characters, excerpt 120-160 characters, slug lowercase hyphens max 120, body max 18000 characters. Do not include external event claims. Return only valid JSON.`
  }),signal:AbortSignal.timeout(25000),cache:"no-store"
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
 return {title,slug,excerpt,body:stripBlogHashes(body)};
}
// Separate editorial pass for autonomous drafts. No publishing occurs in this function.
export async function reviewScheduledBlogDraft(job:DraftJob,article:BlogDraft):Promise<BlogDraft>{
 const key=process.env.BLOG_OPENAI_API_KEY;
 if(!key)throw Error("JUDAH editorial review is not configured");
 const response=await fetch("https://api.openai.com/v1/responses",{
  method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
  body:JSON.stringify({
   model:process.env.BLOG_AI_MODEL||"gpt-4.1-mini",store:false,max_output_tokens:3600,
   instructions:`${programmeBrief} You are a careful, independent Christian editorial reviewer for Worship Unscripted Birmingham. Assess and improve the supplied draft before it reaches a human editor. Check exact biblical attributions and original historical audiences, especially Psalm 42 (sons of Korah, not David) and Jeremiah 29:11 (Babylonian exiles, not an unconditional individual promise). Check: (1) a clear article thesis and whether the title's question is answered; (2) Scripture context, reference accuracy and responsible distinction between biblical text, interpretation and application; (3) Christ-centred theological clarity without claiming contested views as certain; (4) specific, realistic Christian-life applications; (5) fresh, natural British English without repeated filler or a redundant closing summary; (6) the ministry's actual, provisional status without invented events, testimonies, venues, speakers, results or quotations; (7) natural SEO language and accurate excerpt. Do not assert you have independently verified biblical quotations or facts with external sources. Improve the text directly where necessary. You MUST NOT approve content with serious factual, biblical or invented-ministry claims you cannot responsibly correct. Respond ONLY with valid JSON containing exactly these keys: approved (boolean), issues (array of short strings, up to 5), article (object with exactly title, slug, excerpt, body). If approved is false, issues must explain why. No # symbols, hashtags, Markdown heading markers, HTML, markdown links or fabricated quotations. Keep the article similar in intended topic and approximate length. A separate independent Scripture-grounded final audit is mandatory before any autonomous eligibility decision. No publication occurs during this review.\n${JUDAH_EDITORIAL_KNOWLEDGE}`,
   input:JSON.stringify({topic:job.topic,length:job.length,primary_keyword:job.primary_keyword||"",article})
  }),signal:AbortSignal.timeout(30000),cache:"no-store"
 });
 if(!response.ok)throw Error("JUDAH editorial review failed (HTTP "+response.status+")");
 const p=await response.json() as {output?:Array<{content?:Array<{type?:string;text?:string}>}>};
 const value=(p.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==="output_text").map(x=>x.text||"").join("\n").trim();
 let parsed:unknown;
 try{parsed=JSON.parse(value.replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""))}catch{throw Error("JUDAH editorial review returned invalid JSON")}
 if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))throw Error("JUDAH editorial review returned an invalid decision");
 const verdict=parsed as Record<string,unknown>;
 if(verdict.approved!==true){
  const issues=Array.isArray(verdict.issues)?verdict.issues.filter((x):x is string=>typeof x==="string").slice(0,2).join("; "):"";
  throw Error("JUDAH editorial review rejected draft"+(issues?": "+issues.slice(0,110):""));
 }
 const reviewed=verdict.article;
 if(!reviewed||typeof reviewed!=="object"||Array.isArray(reviewed))throw Error("JUDAH editorial review returned no article");
 const raw=reviewed as Record<string,unknown>;
 const title=clean(raw.title,180),excerpt=clean(raw.excerpt,300),body=clean(raw.body,18000);
 const proposal=clean(raw.slug,120);
 const slug=validSlug(proposal)?proposal:slugify(title);
 const words=body.split(/\s+/).filter(Boolean).length;
 const minimum=job.length==="short"?170:job.length==="long"?500:280;
 if(!title||!validSlug(slug)||excerpt.length<90||excerpt.length>180||body.length<100||words<minimum)
  throw Error("JUDAH editorial review returned an incomplete article");
 return {title,slug,excerpt,body:stripBlogHashes(body)};
}
// One bounded, targeted correction attempt only after a substantive editorial rejection.
// Model/network failures do not trigger extra billable rewrite calls.
async function reviseScheduledBlogDraft(job:DraftJob,article:BlogDraft,feedback:string):Promise<BlogDraft>{
 const key=process.env.BLOG_OPENAI_API_KEY;
 if(!key)throw Error("JUDAH revision API is not configured");
 const response=await fetch("https://api.openai.com/v1/responses",{
  method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
  body:JSON.stringify({
   model:process.env.BLOG_AI_MODEL||"gpt-4.1-mini",store:false,max_output_tokens:3200,
   instructions:`You are JUDAH's Christian editorial reviser. ${programmeBrief} Correct the specific faults identified by editorial review, without changing the requested topic. Correct faulty Psalm 42 attribution (sons of Korah, not David) and decontextualised Jeremiah 29:11 promises when present. Keep Bible references accurate and contextual; do not invent quotations, events or testimonies. Preserve truthful, original, Christ-centred British English with practical application. Return only JSON with title,slug,excerpt,body. Body uses standalone headings, never hashtags, HTML or Markdown markers. The output remains an unpublished draft pending independent final audit and separately authorised publication activation.\n${JUDAH_EDITORIAL_KNOWLEDGE}`,
   input:JSON.stringify({topic:job.topic,feedback:feedback.slice(0,450),article})
  }),signal:AbortSignal.timeout(20000),cache:"no-store"
 });
 if(!response.ok)throw Error("JUDAH editorial rewrite failed (HTTP "+response.status+")");
 const payload=await response.json() as {output?:Array<{content?:Array<{type?:string;text?:string}>}>};
 const raw=(payload.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==="output_text").map(x=>x.text||"").join("\n").trim();
 let data:Record<string,unknown>;
 try{data=JSON.parse(raw.replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""))}catch{throw Error("JUDAH editorial rewrite returned invalid JSON")}
 const title=clean(data.title,180),excerpt=clean(data.excerpt,300),body=stripBlogHashes(clean(data.body,18000));
 const proposed=clean(data.slug,120);
 const slug=validSlug(proposed)?proposed:slugify(title);
 if(!title||!excerpt||body.length<100||!validSlug(slug))throw Error("JUDAH editorial rewrite produced incomplete content");
 return {title,slug,excerpt,body};
}
type ProposedTopic={topic:string;angle:string;primary_keyword:string;supporting_keywords:string[];search_intent:"informational"|"local"|"navigational";seo_rationale:string};
const EDITORIAL_KEYWORD_THEMES = [
 {group:"Birmingham local discovery",candidates:["Christian worship Birmingham","worship nights Birmingham","Christian prayer gathering Birmingham","interdenominational worship Birmingham"],intent:"local",note:"Location-specific editorial hypotheses, not verified search volume"},
 {group:"Biblical worship teaching",candidates:["what is authentic worship","worship in spirit and truth","worship beyond music","biblical meaning of worship"],intent:"informational",note:"Answer Scripture-grounded questions without exaggeration"},
 {group:"Christian unity and community",candidates:["Christian unity in worship","interdenominational worship","Christian fellowship and prayer","worship as a lifestyle"],intent:"informational",note:"Help readers discover the mission without claiming an event has taken place"}
];

async function chooseTopicsFromKnowledge(slots:Array<{due:Date;weekday:string}>, history:string[],signals:Array<{query:string;clicks:number;impressions:number}>):Promise<ProposedTopic[]>{
 const key=process.env.BLOG_OPENAI_API_KEY;
 if(!key)throw Error("No OpenAI API key configured for JUDAH topic planning");
 const response=await fetch("https://api.openai.com/v1/responses",{
  method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
  body:JSON.stringify({
   model:process.env.BLOG_AI_MODEL||"gpt-4.1-mini",store:false,max_output_tokens:1200,
   instructions:`You are JUDAH, editorial strategist for Worship Unscripted Birmingham.
Plan exactly ${slots.length} distinct, original, helpful Christian worship blog topics based ONLY on the verified knowledge provided below. Give every angle a clear link to our planned studio programme, such as shared prayer, Scripture, fellowship or worship across churches. You choose topics, not the human editor. Vary teaching, spiritual reflection, practical worship and community guidance. Avoid already-used topics and near duplicates. Never fabricate factual claims, gatherings or biblical quotations.
Output a valid JSON object with a "topics" array of exactly ${slots.length} objects. Each must contain: "topic" (8–120 characters), "angle" (20–200 characters), "primary_keyword" (3–140 characters), "supporting_keywords" (array of 2–5 relevant short phrases), "search_intent" ("informational" or "local" or "navigational"), and "seo_rationale" (30–200 characters explaining why the article helps a searcher). Avoid competing with existing article pages. If Google Search Console data is included, prioritise queries with impressions but limited clicks when relevant. Keyword themes are research hypotheses; do NOT invent search-volume, ranking, CPC, difficulty or trend measurements. No keyword stuffing. Nothing else.
KNOWLEDGE BASE:
${JUDAH_EDITORIAL_KNOWLEDGE}\nEDITORIAL KEYWORD IDEAS (not search-volume data):\n${JSON.stringify(EDITORIAL_KEYWORD_THEMES)}`,
   input:`Plan topics for ${slots.map(s=>s.weekday+" "+s.due.toISOString().slice(0,10)).join(", ")}.
Previously written, published or planned topics/headlines (do not repeat):
${history.slice(0,60).map((t,i)=>`${i+1}. ${t.slice(0,180)}`).join("\n")||"None"}\nReal Search Console query rows, where provided (clicks, impressions, not estimated demand):\n${signals.length?signals.map(s=>`${s.query}: ${s.clicks} clicks, ${s.impressions} impressions`).join("\n"):"No Search Console query metrics connected. Treat keywords as editorial hypotheses only."}`
  }),signal:AbortSignal.timeout(20000),cache:"no-store"
 });
 if(!response.ok)throw Error("JUDAH topic research failed with HTTP "+response.status);
 const p=await response.json() as {output?:Array<{content?:Array<{type?:string;text?:string}>}>};
 const value=(p.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==="output_text").map(x=>x.text||"").join("\n").trim();
 let parsed:unknown;
 try{parsed=JSON.parse(value.replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,""))}catch{throw Error("JUDAH returned invalid topic-plan JSON")}
 const topics=(parsed as {topics?:unknown})?.topics;
 if(!Array.isArray(topics)||topics.length!==slots.length)throw Error("JUDAH did not propose the expected number of topics");
 const planned=topics.map((item):ProposedTopic=>{
  const t=item as Record<string,unknown>;return {topic:clean(t?.topic,120),angle:clean(t?.angle,200),
   primary_keyword:clean(t?.primary_keyword,140),supporting_keywords:Array.isArray(t?.supporting_keywords)?t.supporting_keywords.filter((x:unknown)=>typeof x==="string").slice(0,5).map((x:string)=>clean(x,120)):[],
   search_intent:["informational","local","navigational"].includes(String(t?.search_intent))?String(t.search_intent) as ProposedTopic["search_intent"]:"informational",
   seo_rationale:clean(t?.seo_rationale,200)};
 });
 if(planned.some(t=>t.topic.length<8||t.angle.length<20||t.primary_keyword.length<3||t.seo_rationale.length<30))throw Error("JUDAH returned incomplete topic proposals");
 const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9 ]/g,"").replace(/\s+/g," ").trim();
 const old=new Set(history.map(normalize));
 if(planned.some(p=>old.has(normalize(p.topic)))||new Set(planned.map(p=>normalize(p.topic))).size!==planned.length)
  throw Error("JUDAH proposed a duplicate topic; retry later");
 return planned;
}
async function planUpcomingTopics(){
 if(process.env.JUDAH_BLOG_AUTOPLAN_ENABLED!=="true")return 0;
 const db=blogDb(),now=new Date();
 const slots:Array<{due:Date;weekday:string}>=[];
 for(const [n,desired] of [2,5].entries()){
  const due=new Date(now);due.setUTCHours(8,0,0,0);
  let offset=(desired-due.getUTCDay()+7)%7;
  if(offset===0&&due.getTime()<=now.getTime())offset=7;
  due.setUTCDate(due.getUTCDate()+offset);
  const exists=await db.query("SELECT id FROM public.wu_blog_schedule WHERE draft_due_at=$1 LIMIT 1",[due.toISOString()]);
  if(!exists.rowCount)slots.push({due,weekday:n===0?"Tuesday":"Friday"});
 }
 if(!slots.length)return 0;
 const past=await db.query(`SELECT heading FROM (SELECT topic AS heading,created_at AS date FROM public.wu_blog_schedule
   UNION ALL SELECT title AS heading,created_at AS date FROM public.wu_blog_posts) all_history
   ORDER BY date DESC LIMIT 60`);
 const history=past.rows.map((r:{heading:string})=>r.heading);
 const queryRows=await db.query(`SELECT query,clicks,impressions FROM public.wu_blog_search_queries
   WHERE impressions>0 ORDER BY impressions DESC,clicks ASC LIMIT 30`);
 const signals=queryRows.rows as Array<{query:string;clicks:number;impressions:number}>;
 const selected=await chooseTopicsFromKnowledge(slots,history,signals);
 let added=0;
 for(let i=0;i<slots.length;i++){
  const topic=selected[i].topic;
  const r=await db.query(`INSERT INTO public.wu_blog_schedule(topic,tone,length,draft_due_at,origin,primary_keyword,supporting_keywords,search_intent,seo_rationale,seo_source)
    VALUES($1,'Warm and reflective','medium',$2,'auto',$3,$4,$5,$6,$7)
    ON CONFLICT DO NOTHING RETURNING id`,[topic,slots[i].due.toISOString(),selected[i].primary_keyword,selected[i].supporting_keywords,selected[i].search_intent,selected[i].seo_rationale,signals.length?"search_console_and_editorial":"editorial_hypothesis"]);
  added+=r.rowCount||0;
 }
 return added;
}
export async function runJudahBlogSchedule(oidcToken:string,allowPublishing=false){
 const db=blogDb();
 let planned=0,planningError:string|null=null,searchConsoleError:string|null=null,searchConsoleRows=0;
 try{const gsc=await syncJudahSearchQueries(oidcToken);searchConsoleRows=gsc.rows}
 catch(e){searchConsoleError=e instanceof Error?e.message.slice(0,130):"Search Console sync unavailable"}
 try{planned=await planUpcomingTopics()}catch(e){planningError=e instanceof Error?e.message.slice(0,130):"JUDAH topic planning failed"}
 let v5Published=0;
 // Fail closed when migration 017 isn't installed. A flagged draft alone never authorises release.
 const v5Schema=await db.query("SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND table_name='wu_blog_schedule' AND column_name IN ('auto_publish_eligible','auto_publish_audit','auto_publish_eligible_at','auto_publish_content_hash')");
 const v5Ready=Number(v5Schema.rows[0]?.n)===4;
 // Keep the legacy human-approved scheduler, but never run it without explicit approval.
 // v5 autonomous publication also requires a SECOND explicit flag and a fresh audit matching exact content.
 const humanPublished={rowCount:0};
 if(allowPublishing&&autonomyEnabled()&&v5Ready){
  const due=await db.query("SELECT id FROM public.wu_blog_posts WHERE status='draft' AND scheduled_approved_at IS NOT NULL AND scheduled_publish_at<=now() ORDER BY scheduled_publish_at LIMIT 2");
  await Promise.all(due.rows.map(async ({id})=>{
   if(await publishCovered(db,id,true).catch(()=>false))humanPublished.rowCount++;
   else console.warn("Scheduled post held for cover retry",id);
  }));
  const queued=await db.query(`SELECT s.id AS job_id,s.post_id,s.auto_publish_audit,p.title,p.slug,p.excerpt,p.body,p.cover_image_url,p.cover_image_alt
     FROM public.wu_blog_schedule s JOIN public.wu_blog_posts p ON p.id=s.post_id
     WHERE s.state='drafted' AND s.auto_publish_eligible=TRUE
     AND s.auto_publish_eligible_at <= now()-interval '24 hours'
     AND p.status='draft' AND p.scheduled_publish_at IS NULL AND p.scheduled_approved_at IS NULL
     ORDER BY s.auto_publish_eligible_at ASC LIMIT 2`);
  for(const candidate of queued.rows){
   const article:BlogDraft={title:candidate.title,slug:candidate.slug,excerpt:candidate.excerpt,body:candidate.body};
   const audit=candidate.auto_publish_audit as V5Audit|null;
   if(!audit||!eligibleForAutomaticPublishing(audit,article))continue;
   const cover=await prepareCover(candidate.post_id).catch(()=>null);
   if(!cover){console.warn("JUDAH post held for cover retry",candidate.post_id);continue}
   const client=await db.connect();
   try{
    await client.query("BEGIN");
    const locked=await client.query(`SELECT s.auto_publish_eligible,s.auto_publish_audit,s.auto_publish_content_hash,
      p.cover_image_url,p.cover_image_alt,p.status,p.title,p.slug,p.excerpt,p.body,p.scheduled_publish_at,p.scheduled_approved_at
      FROM public.wu_blog_schedule s JOIN public.wu_blog_posts p ON p.id=s.post_id
      WHERE s.id=$1 AND p.id=$2 FOR UPDATE OF s,p`,[candidate.job_id,candidate.post_id]);
    const row=locked.rows[0];
    const current=row&&{title:row.title,slug:row.slug,excerpt:row.excerpt,body:row.body};
    if(!row||row.status!=="draft"||!row.auto_publish_eligible||row.scheduled_publish_at||row.scheduled_approved_at||
       row.cover_image_url!==candidate.cover_image_url||row.cover_image_alt!==candidate.cover_image_alt||
       !current||contentFingerprint(cover)!==contentFingerprint(current)||!eligibleForAutomaticPublishing(row.auto_publish_audit as V5Audit,current)||
       row.auto_publish_content_hash!==contentFingerprint(current)||!autonomyEnabled()){
      await client.query("ROLLBACK");continue;
    }
    const published=await client.query("UPDATE public.wu_blog_posts SET status='published',published_at=now(),updated_at=now(),cover_image_url=$2,cover_image_alt=$3,cover_photo_credit='',cover_photo_source=NULL WHERE id=$1 AND status='draft' RETURNING id",[candidate.post_id,cover.cover_image_url,cover.cover_image_alt]);
    if(!published.rowCount){await client.query("ROLLBACK");continue}
    await client.query("UPDATE public.wu_blog_schedule SET auto_publish_eligible=FALSE,updated_at=now() WHERE id=$1",[candidate.job_id]);
    await client.query("COMMIT");v5Published++;
   }catch(e){await client.query("ROLLBACK");throw e}finally{client.release()}
  }
 }
 // v4 requires migration 016; v5 draft generation continues but never grants eligibility without 017.
 const schema=await db.query("SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND table_name='wu_blog_schedule' AND column_name IN ('editorial_report','review_status','reviewed_at','revision_count')");
 if(Number(schema.rows[0]?.n)!==4)return {planned,drafted:0,failed:0,published:(humanPublished.rowCount||0)+v5Published,
  planningError:"JUDAH writing paused: run migration 016 first.",searchConsoleRows,searchConsoleError};
 // Claim one due writing job per invocation; stale leases can be retried once.
 const claim=await db.query(`UPDATE public.wu_blog_schedule SET state='processing',attempts=attempts+1,started_at=now(),updated_at=now(),last_error=NULL
   WHERE id IN (SELECT id FROM public.wu_blog_schedule
     WHERE (state='planned' AND draft_due_at<=now()) OR
       (state='processing' AND started_at<now()-interval '15 minutes' AND attempts<2)
     ORDER BY draft_due_at ASC LIMIT 1 FOR UPDATE SKIP LOCKED)
   RETURNING id,topic,tone,length,draft_due_at,primary_keyword,supporting_keywords,search_intent,seo_rationale`);
 let drafted=0,failed=0;
 for(const job of claim.rows as DraftJob[]){
  let generated:BlogDraft|null=null;
  let report:EditorialReport|null=null;
  let revisionCount=0;
  try{
   generated=await generateScheduledBlogDraft(job);
   let article:BlogDraft;
   try{
    article=await reviewScheduledBlogDraft(job,generated);
    report=inspectEditorialDraft(article,job.length);
    if(report.status!=="review_ready")throw Error("JUDAH v4 quality checks require revision: "+report.issues.join("; ").slice(0,100));
   }catch(initialError){
    const reason=initialError instanceof Error?initialError.message:"Editorial rejection";
    if(!/editorial review rejected draft|v4 quality checks require revision/i.test(reason))throw initialError;
    revisionCount=1;
    generated=await reviseScheduledBlogDraft(job,generated,reason);
    article=await reviewScheduledBlogDraft(job,generated);
    report=inspectEditorialDraft(article,job.length,revisionCount);
    if(report.status!=="review_ready")throw Error("JUDAH v4 final checks rejected revision: "+report.issues.join("; ").slice(0,100));
   }
   // v5's stricter second opinion cannot silently convert uncertainty into approval.
   let autonomyAudit:V5Audit|null=null;
   if(v5Ready){
    autonomyAudit=await auditAutonomousDraft(job,article);
    if(autonomyAudit.decision!=="eligible"&&revisionCount===0){
     revisionCount=1;
     const feedback=autonomyAudit.reasons.slice(0,3).join("; ");
     try{
      const corrected=await reviseScheduledBlogDraft(job,article,feedback);
      const rereviewed=await reviewScheduledBlogDraft(job,corrected);
      const newReport=inspectEditorialDraft(rereviewed,job.length,revisionCount);
      if(newReport.status==="review_ready"){
       article=rereviewed;
       report=newReport;
       autonomyAudit=await auditAutonomousDraft(job,article);
      }
     }catch{ /* Keep the original, held article; final review failed closed. */ }
    }
   }
   // Idempotent: insert post in transaction with job row locked.
   const client=await db.connect();
   try{
    await client.query("BEGIN");
    const check=await client.query("SELECT state,post_id FROM public.wu_blog_schedule WHERE id=$1 FOR UPDATE",[job.id]);
    if(check.rows[0]?.state!=="processing"||check.rows[0]?.post_id){await client.query("ROLLBACK");continue}
    const slug=article.slug+"-"+job.id;
    // The stored slug includes the job ID; attest the exact saved article, not the proposal.
    const storedArticle:BlogDraft={...article,slug:slug.slice(0,120)};
    const storedAudit=autonomyAudit?{...autonomyAudit,contentHash:contentFingerprint(storedArticle)}:null;
    const ins=await client.query(`INSERT INTO public.wu_blog_posts(slug,title,excerpt,body,status)
      VALUES($1,$2,$3,$4,'draft') RETURNING id`,[slug.slice(0,120),article.title,article.excerpt,article.body]);
    if(v5Ready){
     const eligible=storedAudit!==null&&eligibleForAutomaticPublishing(storedAudit,storedArticle);
     await client.query(`UPDATE public.wu_blog_schedule SET state='drafted',post_id=$2,review_status=$3,
      editorial_report=$4::jsonb,reviewed_at=now(),revision_count=$5,updated_at=now(),last_error=NULL,
      auto_publish_eligible=$6,auto_publish_audit=$7::jsonb,
      auto_publish_eligible_at=CASE WHEN $6 THEN now() ELSE NULL END,
      auto_publish_content_hash=$8 WHERE id=$1`,[
       job.id,ins.rows[0].id,eligible?"review_ready":"needs_attention",
       JSON.stringify(report),revisionCount,eligible,storedAudit?JSON.stringify(storedAudit):null,
       storedAudit?.contentHash||null
      ]);
    }else{
     await client.query(`UPDATE public.wu_blog_schedule SET state='drafted',post_id=$2,review_status='needs_attention',
      editorial_report=$3::jsonb,reviewed_at=now(),revision_count=$4,updated_at=now(),last_error=NULL WHERE id=$1`,
      [job.id,ins.rows[0].id,JSON.stringify(report),revisionCount]);
    }
    await client.query("COMMIT");drafted++;
   }catch(e){await client.query("ROLLBACK");throw e}finally{client.release()}
  }catch(e){
   failed++;
   const message=e instanceof Error?e.message.slice(0,180):"Generation failed";
   const failureReport=report|| (generated?inspectEditorialDraft(generated,job.length):null);
   if(failureReport){failureReport.revisionCount=revisionCount;failureReport.status="needs_attention";failureReport.issues.push("Editorial processing failed: "+message)}
   await db.query("UPDATE public.wu_blog_schedule SET state='failed',review_status='needs_attention',editorial_report=$3::jsonb,reviewed_at=now(),revision_count=$4,last_error=$2,updated_at=now() WHERE id=$1 AND state='processing'",[job.id,message,failureReport?JSON.stringify(failureReport):null,revisionCount]);
  }
 }
 return {planned,drafted,failed,published:(humanPublished.rowCount||0)+v5Published,planningError,searchConsoleRows,searchConsoleError};
}
