"use client";
import {useEffect,useState,type FormEvent} from "react";
import Link from "next/link";
import {CalendarClock,ArrowLeft,RefreshCw,PlayCircle,Send,SquarePen} from "lucide-react";

type EditorialReport={version:string;status:string;overall:number;scores:Record<string,number>;issues:string[];scriptureReferences:string[];scriptureCheck:string;revisionCount:number;reviewedAt:string};
type Job={auto_publish_eligible?:boolean;auto_publish_eligible_at?:string|null;auto_publish_audit?:{version:string;decision:string;reasons:string[];references:Array<{reference:string;verified:boolean}>;checkedAt:string}|null;review_status?:string;editorial_report?:EditorialReport|null;reviewed_at?:string|null;revision_count?:number;id:number;topic:string;tone:string;length:string;state:string;draft_due_at:string;post_id:number|null;post_title:string|null;last_error:string|null;attempts:number;primary_keyword:string|null;supporting_keywords:string[];search_intent:string|null;seo_rationale:string|null;seo_source:string};
type QuerySignal={query:string;clicks:number;impressions:number;period_start:string;period_end:string};
type Preflight={environment:string;mode:string;draftOnlyReady:boolean;checks:Record<string,boolean>;database:{connected:boolean;v4MigrationReady:boolean;v5MigrationReady:boolean;v5EligibleDrafts:number;v5HeldDrafts:number;pendingApprovedPosts:number;overdueApprovedPosts:number;plannedJobs:number;failedJobs:number};databaseError:string|null;blockers:string[];checkedAt:string;note:string};
type QueuePost={id:number;title:string;slug:string;status:string;scheduled_publish_at:string;scheduled_approved_at:string};
const box={background:"#fff",border:"1px solid #e2e8e1",borderRadius:16,padding:"clamp(18px,4vw,30px)"} as const;
const field={width:"100%",padding:"11px 13px",font:"inherit",boxSizing:"border-box" as const,border:"1px solid #b7c9bc",borderRadius:9};
const btn={padding:"10px 14px",background:"#214b3d",color:"white",border:"none",borderRadius:9,fontWeight:700,cursor:"pointer"} as const;
function format(date:string){return new Date(date).toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/London"})}
function localInitial(){const d=new Date(Date.now()+86400000);return String(d.getFullYear())+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")+"T08:00"}
async function request(url:string,options?:RequestInit){const r=await fetch(url,{cache:"no-store",...options});const j=await r.json() as Record<string,unknown>;if(!r.ok){const checks=j.configuration as Record<string,boolean>|undefined;const missing=checks?Object.entries(checks).filter(([,ok])=>!ok).map(([key])=>key):[];throw Error(String(j.error||"Request failed")+(missing.length?" Missing or invalid: "+missing.join(", "):""))}return j}
export default function SchedulePage(){
 const [topics,setTopics]=useState<Job[]>([]),[publishing,setPublishing]=useState<QueuePost[]>([]),[searchSignals,setSearchSignals]=useState<QuerySignal[]>([]);
 const [topic,setTopic]=useState(""),[tone,setTone]=useState("Warm and reflective"),[length,setLength]=useState("medium"),[dueAt,setDueAt]=useState(localInitial);
 const [selectedPost,setSelectedPost]=useState(""),[publishAt,setPublishAt]=useState(localInitial);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[configured,setConfigured]=useState(false);
 const [loaded,setLoaded]=useState(false),[autoplan,setAutoplan]=useState(false),[gscConnected,setGscConnected]=useState(false);
 const [gscBusy,setGscBusy]=useState(false),[gscMessage,setGscMessage]=useState("");
 const [runMessage,setRunMessage]=useState("");
 const [runError,setRunError]=useState(false);
 const [preflight,setPreflight]=useState<Preflight|null>(null);
 const [preflightBusy,setPreflightBusy]=useState(false);
 const [preflightError,setPreflightError]=useState("");
 async function checkPreflight(){
  setPreflightBusy(true);setPreflightError("");
  try{const data=await request("/api/blog-admin/preflight");setPreflight(data as unknown as Preflight)}
  catch(e){setPreflightError(e instanceof Error?e.message:"Unable to run preflight")}
  finally{setPreflightBusy(false)}
 }

 async function checkGoogle(action:"test"|"sync"){
  setGscBusy(true);setGscMessage("");
  try{
   const r=await request("/api/blog-admin/search-console",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action})});
   setGscMessage(action==="test"?"Google Search Console connection verified (read-only access).":r.synced?"Imported "+r.rows+" real search query rows.":"Connection verified; recent metrics already imported.");
   await refresh();
  }catch(e){setGscMessage(e instanceof Error?e.message:"Google Search Console connection unsuccessful")}
  finally{setGscBusy(false)}
 }

 async function refresh(){
  try{const r=await request("/api/blog-admin/schedule");setTopics((r.items||[]) as Job[]);setPublishing((r.publishing||[]) as QueuePost[]);setSearchSignals((r.searchSignals||[]) as QuerySignal[]);setConfigured(Boolean(r.automationConfigured));setAutoplan(Boolean(r.autoplanEnabled));setGscConnected(Boolean(r.searchConsoleConnected));setLoaded(true)}
  catch(e){setError(e instanceof Error?e.message:"Unable to load calendar");setLoaded(true)}
 }
 useEffect(()=>{void refresh()},[]);
 async function action(data:Record<string,unknown>){
  setError("");setNotice("");setBusy(true);
  if(data.action==="run"){setRunError(false);setRunMessage("JUDAH is checking SEO data and planning the next article topics…")}
  try{
   const result=await request("/api/blog-admin/schedule",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
   if(data.action==="run"){
    const planned=Number(result.planned||0),drafted=Number(result.drafted||0),failed=Number(result.failed||0);
    const details=[result.planningError?`Topic planning: ${String(result.planningError)}`:"",result.searchConsoleError?`Search Console: ${String(result.searchConsoleError)}`:""].filter(Boolean);
    const message=`Run finished: ${planned} topic(s) planned, ${drafted} draft(s) written, ${failed} draft(s) failed.`;
    setRunError(Boolean(result.planningError)||failed>0);
    setRunMessage([message,...details,planned===0&&drafted===0&&!details.length?"No articles were due. Check the Tuesday/Friday schedule or previously planned topics.":""].filter(Boolean).join(" "));
   }else setNotice("Schedule updated successfully.");
   await refresh();
  }catch(e){
   const message=e instanceof Error?e.message:"Unable to update schedule";
   if(data.action==="run"){setRunError(true);setRunMessage(`JUDAH run failed: ${message}`)}else setError(message);
  }finally{setBusy(false)}
 }
 function plan(e:FormEvent){e.preventDefault();if(!topic.trim()||!dueAt)return;void action({action:"plan",topic,tone,length,dueAt:new Date(dueAt).toISOString()})}
 function approve(e:FormEvent){e.preventDefault();if(!selectedPost||!publishAt)return;void action({action:"approvePublish",id:Number(selectedPost),publishAt:new Date(publishAt).toISOString()})}
 const drafted=topics.filter(x=>x.state==="drafted");
 return <main style={{minHeight:"100vh",background:"#f4f5ef",color:"#19342c",fontFamily:"system-ui,sans-serif",padding:"30px max(16px,calc((100vw - 1120px)/2)) 90px"}}>
  <Link href="/blog-admin" style={{color:"#285844",display:"inline-flex",alignItems:"center",gap:7}}><ArrowLeft size={16}/> Back to Blog Manager</Link>
  <header style={{margin:"30px 0"}}><p style={{fontSize:12,letterSpacing:2}}>WORSHIP UNSCRIPTED BIRMINGHAM</p><h1 style={{fontSize:"clamp(30px,5vw,48px)",margin:"8px 0"}}>JUDAH Content Calendar</h1><p style={{lineHeight:1.7}}>Plan the writing, review AI drafts and approve future publication. All dates shown in UK local time.</p></header>
  {error&&<p role="alert" style={{background:"#ffe5e2",padding:14,borderRadius:9,color:"#9b2f27"}}>{error}</p>}
  {notice&&<p role="status" style={{background:"#e3f3e7",padding:14,borderRadius:9}}>{notice}</p>}
  <div style={{background:configured?"#e1f1e4":"#fff1d8",borderRadius:12,padding:15,marginBottom:22}}>
   <strong>{configured?"Daily automation configured":"Daily automation not enabled yet"}</strong>
   <p style={{fontSize:13,margin:"5px 0 0",lineHeight:1.65}}>JUDAH checks the writing queue daily. Manual 'Let JUDAH plan and write' runs never publish posts. {autoplan?"Automatic topic planning is enabled for Tuesday and Friday drafts.":"Automatic topic planning is off; you can still schedule topics manually."} JUDAH v5 independently checks Scripture and editorial quality; rejected drafts are held. Automatic publication stays disabled until separate activation of both publishing switches. The daily cron activates only after the Production release and environment setup.</p>
  </div>
  <section style={{...box,marginBottom:20}}>
   <h2 style={{fontSize:22,marginTop:0}}>Production readiness preflight</h2>
   <p style={{fontSize:13,lineHeight:1.7}}>Read-only checks for the environment serving this page. No credentials, article text or private database details are displayed. Run separately on Preview and Production after deployment.</p>
   <button type="button" style={btn} disabled={preflightBusy} onClick={()=>void checkPreflight()}>{preflightBusy?"Checking…":"Run readiness preflight"}</button>
   {preflightError&&<p role="alert" style={{color:"#993b26"}}>{preflightError}</p>}
   {preflight&&<div role="status" style={{marginTop:14,fontSize:13,lineHeight:1.7}}>
    <p><strong>Environment:</strong> {preflight.environment} · <strong>Publishing mode:</strong> {preflight.mode==="draft_only"?"Draft-only":"Auto-publishing enabled"} · <strong>Draft-only readiness:</strong> {preflight.draftOnlyReady?"Configuration checks passed":"Action required"}</p>
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{Object.entries(preflight.checks).map(([name,enabled])=><span key={name} style={{padding:"5px 8px",background:enabled?"#e0eee5":"#fff0d5",borderRadius:7}}>{name.replace(/([A-Z])/g," $1")}: {enabled?"Yes":"No"}</span>)}</div>
    <p><strong>Queue snapshot:</strong> {preflight.database.v5EligibleDrafts||0} v5 eligible draft(s), {preflight.database.v5HeldDrafts||0} v5 held draft(s), {preflight.database.pendingApprovedPosts} approved scheduled post(s), {preflight.database.overdueApprovedPosts} overdue, {preflight.database.plannedJobs} planned writing jobs, {preflight.database.failedJobs} failed jobs.</p>
    {preflight.blockers.length>0&&<><strong>Release blockers:</strong><ul>{preflight.blockers.map((message,i)=><li key={i}>{message}</li>)}</ul></>}
    {preflight.databaseError&&<p>{preflight.databaseError}</p>}
    <p style={{color:"#586b5f"}}>{preflight.note}</p>
   </div>}
  </section>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,330px),1fr))",gap:18}}>
   <section style={box}><h2 style={{fontSize:23,marginTop:0}}>Optional: suggest a topic yourself</h2><p style={{fontSize:13,lineHeight:1.7}}>JUDAH chooses topics automatically from the Worship Unscripted knowledge base and avoids repeating past articles. You only need this form if you have a specific idea to add.</p>
    <form onSubmit={plan}>
     <label htmlFor="calendar-topic" style={{display:"block",margin:"12px 0 6px",fontWeight:700}}>Topic</label>
     <textarea id="calendar-topic" style={field} rows={3} minLength={8} maxLength={500} required placeholder="e.g. Worship beyond Sunday: how faith shapes everyday life" value={topic} onChange={e=>setTopic(e.target.value)}/>
     <label htmlFor="calendar-tone" style={{display:"block",margin:"12px 0 6px",fontWeight:700}}>Style</label>
     <select id="calendar-tone" style={field} value={tone} onChange={e=>setTone(e.target.value)}>
      {["Warm and reflective","Biblical teaching","Encouraging and conversational","Practical and informative"].map(s=><option key={s}>{s}</option>)}
     </select>
     <label htmlFor="calendar-length" style={{display:"block",margin:"12px 0 6px",fontWeight:700}}>Length</label>
     <select id="calendar-length" style={field} value={length} onChange={e=>setLength(e.target.value)}><option value="short">Short</option><option value="medium">Medium</option><option value="long">Long</option></select>
     <label htmlFor="calendar-due" style={{display:"block",margin:"12px 0 6px",fontWeight:700}}>Write draft on (UK local time)</label>
     <input id="calendar-due" style={field} type="datetime-local" required value={dueAt} onChange={e=>setDueAt(e.target.value)}/>
     <button disabled={busy} style={{...btn,marginTop:17}}><CalendarClock size={16} style={{display:"inline",verticalAlign:"middle"}}/> Schedule writing</button>
    </form>
   </section>
   <section style={box}><h2 style={{fontSize:23,marginTop:0}}>Schedule approved publication</h2>
    <p style={{fontSize:14,lineHeight:1.7}}>Only schedule articles you've personally opened, reviewed and saved as drafts in the Blog Manager. You explicitly approve the selected article and time.</p>
    <form onSubmit={approve}>
     <label htmlFor="approval-post" style={{display:"block",margin:"12px 0 6px",fontWeight:700}}>Choose reviewed draft</label>
     <select id="approval-post" style={field} required value={selectedPost} onChange={e=>setSelectedPost(e.target.value)}>
      <option value="">Choose a draft</option>
      {drafted.filter(j=>j.post_id).map(j=><option key={j.id} value={j.post_id!}>{j.post_title||j.topic}</option>)}
     </select>
     <p style={{fontSize:12}}>The list includes drafts JUDAH prepared. Manually written drafts can still be published from Blog Manager.</p>
     <label htmlFor="approval-date" style={{display:"block",margin:"12px 0 6px",fontWeight:700}}>Publish on (UK local time)</label>
     <input id="approval-date" style={field} type="datetime-local" required value={publishAt} onChange={e=>setPublishAt(e.target.value)}/>
     <button disabled={busy||!selectedPost} style={{...btn,marginTop:17,background:"#7f612e"}}><Send size={16} style={{display:"inline",verticalAlign:"middle"}}/> Approve schedule</button>
    </form>
    <p style={{fontSize:12,lineHeight:1.7}}>Publication runs at the next authorised daily cron after the approved time, not exactly at the minute entered. Editing the draft afterwards clears this approval.</p>
   </section>
  </div>
  <section style={{...box,marginTop:20}}><div style={{display:"flex",justifyContent:"space-between",gap:12,alignItems:"center",flexWrap:"wrap"}}><h2 style={{fontSize:24,margin:"0 0 8px"}}>Writing queue</h2><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" onClick={()=>void refresh()} disabled={busy} style={{...btn,background:"#66786b"}}><RefreshCw size={15} style={{display:"inline",verticalAlign:"middle"}}/> Refresh</button><button type="button" onClick={()=>void action({action:"run"})} disabled={busy||!configured} style={btn}><PlayCircle size={15} style={{display:"inline",verticalAlign:"middle"}}/> {busy?" JUDAH is working…":" Let JUDAH plan and write"}</button></div></div>
   {runMessage&&<p role={runError?"alert":"status"} aria-live="polite" style={{fontSize:14,lineHeight:1.7,padding:14,margin:"12px 0",borderRadius:9,background:runError?"#ffe5e2":"#e3f3e7",color:runError?"#9b2f27":"#19342c",whiteSpace:"pre-wrap"}}>{runMessage}</p>}
   {!loaded?<p>Loading calendar…</p>:topics.length===0?<p>No scheduled articles yet. When automatic planning is enabled, JUDAH will propose topics using the knowledge base, without requiring you to enter ideas.</p>:topics.map(j=><div key={j.id} style={{padding:"15px 0",borderTop:"1px solid #e0e5dd"}}>
    <strong>{j.post_title||j.topic}</strong>
    <p style={{fontSize:13,margin:"6px 0"}}>Draft due: {format(j.draft_due_at)} · Status: <strong>{j.state}</strong>{j.attempts>0?" · Attempts: "+j.attempts:""}</p>
    {j.primary_keyword&&<p style={{fontSize:13,margin:"5px 0"}}><strong>SEO keyword:</strong> {j.primary_keyword} · <strong>Intent:</strong> {j.search_intent||"informational"}<br/><strong>Related:</strong> {(j.supporting_keywords||[]).join(", ")}<br/><span style={{fontSize:12,color:"#69796f"}}>{j.seo_source==="editorial_hypothesis"?"Editorial keyword hypothesis; no measured volume":j.seo_source==="search_console_and_editorial"?"Informed by Search Console signals and editorial research":"Editor-selected"} · {j.seo_rationale||""}</span></p>}
    {j.editorial_report&&<details style={{margin:"12px 0",padding:"12px 14px",border:"1px solid #d6e1d9",borderRadius:9,background:"#f8faf7"}}>
     <summary style={{cursor:"pointer",fontWeight:700}}>Editorial v4: {j.review_status==="review_ready"?"Review-ready":"Needs attention"} · indicative score {j.editorial_report.overall}/100</summary>
     <p style={{fontSize:12,lineHeight:1.6}}>This is an automated editorial assessment, not a verified theological grade. Every Scripture reference and interpretation still needs human review.</p>
     <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
      {Object.entries(j.editorial_report.scores||{}).map(([name,score])=><span key={name} style={{background:"#e4eee7",fontSize:12,borderRadius:6,padding:"5px 8px"}}>{name.replace(/([A-Z])/g," $1")}: {score}</span>)}
     </div>
     <p style={{fontSize:13}}><strong>Scripture citations detected:</strong> {(j.editorial_report.scriptureReferences||[]).join(", ")||"None recognised"} · <strong>Verification:</strong> Required before publication</p>
     {(j.editorial_report.issues||[]).length>0&&<div style={{fontSize:13}}><strong>Editorial observations:</strong><ul>{j.editorial_report.issues.map((issue,i)=><li key={i}>{issue}</li>)}</ul></div>}
    </details>}
    {j.auto_publish_audit&&<details style={{fontSize:13,lineHeight:1.6,margin:"12px 0",padding:12,background:j.auto_publish_eligible?"#e0eee5":"#fff0d5",borderRadius:8}}>
     <summary style={{fontWeight:700,cursor:"pointer"}}>JUDAH v5: {j.auto_publish_eligible?"Eligible after holding period (publishing still controlled by global switches)":"Held from automatic publication"}</summary>
     <p>Scripture references checked: {(j.auto_publish_audit.references||[]).map(r=>r.reference).join(", ")||"No source-verified references"}.</p>
     {(j.auto_publish_audit.reasons||[]).length>0&&<ul>{j.auto_publish_audit.reasons.map((reason,i)=><li key={i}>{reason}</li>)}</ul>}
     <p>AI and passage checks reduce risk but cannot guarantee theological correctness. Publishing remains disabled until separately authorised.</p>
    </details>}
    {j.last_error&&<p style={{fontSize:12,color:"#913f31"}}>Last error: {j.last_error}</p>}
    <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
     {j.post_id&&<Link href="/blog-admin" style={{color:"#235e42",fontSize:13,fontWeight:700,display:"inline-flex",alignItems:"center",gap:5}}><SquarePen size={14}/> Review in editor</Link>}
     {["planned","failed"].includes(j.state)&&<button type="button" disabled={busy} onClick={()=>void action({action:"cancel",id:j.id})} style={{...btn,padding:"6px 9px",fontSize:12,background:"#6a6a61"}}>Cancel</button>}
     {j.state==="failed"&&<button type="button" disabled={busy} onClick={()=>void action({action:"retry",id:j.id})} style={{...btn,padding:"6px 9px",fontSize:12}}>Retry</button>}
    </div>
   </div>)}
  </section>
  <section style={{...box,marginTop:20}}><h2 style={{fontSize:23,marginTop:0}}>SEO research and keyword evidence</h2>
    <div style={{display:"flex",gap:9,flexWrap:"wrap",margin:"12px 0"}}>
      <button type="button" disabled={gscBusy} style={{...btn,fontSize:13}} onClick={()=>void checkGoogle("test")}>{gscBusy?"Checking…":"Test Google connection"}</button>
      <button type="button" disabled={gscBusy} style={{...btn,background:"#596d62",fontSize:13,cursor:gscBusy?"wait":"pointer"}} onClick={()=>void checkGoogle("sync")}>Import search data</button>
      <a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer" style={{fontSize:13,alignSelf:"center",color:"#234b3f"}}>Open Google Search Console</a>
    </div>
    {gscMessage&&<p role="status" style={{fontSize:13,padding:10,background:"#f5f2e8",borderRadius:8}}>{gscMessage}</p>}
<p style={{fontSize:13,lineHeight:1.7}}>JUDAH studies the ministry's knowledge, recent posts and topical keyword ideas, then assigns a primary keyword and search intent to each automatic article. Estimated keyword volumes are never invented.</p>
    {searchSignals.length===0?<p style={{fontSize:13}}>No measured Google Search Console query data has been imported yet. {gscConnected?"Sync is enabled in the calendar; click Import search data to retrieve any available metrics.":"Calendar sync is not enabled or the calendar data could not load. The import button can now report the reason."}</p>:<div>{searchSignals.map(s=><p key={s.query} style={{fontSize:13,borderBottom:"1px solid #e2e8e1",padding:"8px 0"}}><strong>{s.query}</strong>: {s.impressions} impressions, {s.clicks} clicks</p>)}</div>}
   </section>
  <section style={{...box,marginTop:20}}><h2 style={{fontSize:24,marginTop:0}}>Approved publication queue</h2>
   {publishing.length===0?<p>Nothing scheduled for publication.</p>:publishing.map(p=><div key={p.id} style={{padding:"14px 0",borderTop:"1px solid #e0e5dd"}}>
    <strong>{p.title}</strong><p style={{fontSize:13}}>Scheduled: {format(p.scheduled_publish_at)} · Approval recorded</p>
    <button disabled={busy} type="button" style={{...btn,background:"#755b52",padding:"7px 11px",fontSize:13}} onClick={()=>void action({action:"removePublish",id:p.id})}>Remove scheduled publication</button>
   </div>)}
  </section>
  <p style={{fontSize:12,marginTop:26,color:"#5b6f62"}}>JUDAH does not publish AI-written content without explicit editorial approval. Review biblical references, claims, cover images and SEO descriptions before scheduling.</p>
 </main>;
}
