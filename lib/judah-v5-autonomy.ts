import {createHash} from "node:crypto";
import {checkScriptureIntelligence} from "./judah-scripture-intelligence";
import {inspectEditorialDraft} from "./judah-v4-quality";
import type {BlogDraft,DraftJob} from "./judah-blog-scheduler";

export type V5Audit={
 version:"v5";decision:"eligible"|"held";reasons:string[];
 references:{reference:string;source:"World English Bible";verified:boolean}[];
 externalTextVerified:boolean;independentReviewPassed:boolean;contentHash:string;
 checkedAt:string;
};

export function contentFingerprint(article:BlogDraft){
 return createHash("sha256").update(JSON.stringify([article.title,article.slug,article.excerpt,article.body])).digest("hex");
}
export function autonomyEnabled(env:Record<string,string|undefined>=process.env){
 // Both switches must be explicitly true. Unset is a hard stop.
 return env.JUDAH_AUTO_PUBLISH_ENABLED==="true"&&env.JUDAH_V5_AUTO_PUBLISH_ENABLED==="true";
}
export function eligibleForAutomaticPublishing(audit:V5Audit,article:BlogDraft){
 if(!audit||audit.version!=="v5")return false;
 const age=Date.now()-Date.parse(audit.checkedAt);
 // A dated review must be at least a day old (enforced by SQL) but no more than 14 days old.
 // Never release a stale backlog when publishing is switched on later.
 if(!Number.isFinite(age)||age<0||age>14*86400000)return false;
 return audit.decision==="eligible"&&audit.externalTextVerified&&audit.independentReviewPassed&&
  audit.reasons.length===0&&Array.isArray(audit.references)&&audit.references.length>=1&&audit.references.length<=4&&
  audit.references.every(r=>r.verified===true&&r.source==="World English Bible")&&
  audit.contentHash===contentFingerprint(article);
}
function extractReference(text:string){
 // v5 only auto-approves explicitly located book/chapter/verse references.
 const m=text.match(/^(.+?)\s+(\d+):(\d+)(?:[-–](\d+))?$/);
 if(!m)return null;
 const chapter=Number(m[2]),verse=Number(m[3]),end=m[4]?Number(m[4]):verse;
 if(chapter<1||verse<1||end<verse||end-verse>5)return null;
 return {book:m[1],chapter,verse,end};
}
async function lookupVerseText(reference:string){
 const parts=extractReference(reference);
 if(!parts)return null;
 const encoded=encodeURIComponent(parts.book+" "+parts.chapter+":"+parts.verse+(parts.end===parts.verse?"":"-"+parts.end));
 const response=await fetch("https://bible-api.com/"+encoded+"?translation=web",{
  signal:AbortSignal.timeout(7000),cache:"no-store",headers:{Accept:"application/json"}
 });
 if(!response.ok)return null;
 const result=await response.json() as {translation_id?:string;verses?:Array<{chapter?:number;verse?:number;text?:string}>};
 const verses=result.verses||[];
 if(result.translation_id!=="web"||verses.length!==parts.end-parts.verse+1)return null;
 if(verses.some((v,i)=>v.chapter!==parts.chapter||v.verse!==parts.verse+i||typeof v.text!=="string"||!v.text.trim()))return null;
 return verses.map(v=>v.text!.trim()).join(" ").slice(0,2500);
}
function hold(article:BlogDraft,reasons:string[],refs:V5Audit["references"]=[],verified=false,independent=false):V5Audit{
 return {version:"v5",decision:"held",reasons,references:refs,externalTextVerified:verified,
  independentReviewPassed:independent,contentHash:contentFingerprint(article),checkedAt:new Date().toISOString()};
}
export async function auditAutonomousDraft(job:DraftJob,article:BlogDraft):Promise<V5Audit>{
 const quality=inspectEditorialDraft(article,job.length);
 const scripture=checkScriptureIntelligence(article.body);
 const problems:string[]=[];
 if(quality.status!=="review_ready")problems.push("Editorial quality checks did not pass.");
 if(scripture.findings.length)problems.push("Scripture/context check identified issues.");
 if(scripture.references.length<1||scripture.references.length>4)problems.push("Article must have one to four checkable Scripture references.");
 // Direct quotations require translation-specific comparison, currently unsupported.
 if(/[“”"]/.test(article.body))problems.push("Direct quotations require manual translation verification.");
 if(/(?:\b(?:today|tomorrow|tonight|next week|tickets?|register now|sold out)\b)/i.test(article.body)&&
    /(?:\b(?:event|gathering|worship night|attendance|venue)\b)/i.test(article.body))
  problems.push("Potential unverified time-sensitive event claim.");
 const refs:V5Audit["references"]=[];
 const passages:{reference:string;text:string}[]=[];
 for(const ref of scripture.references.slice(0,5)){
  const parsed=extractReference(ref.text);
  if(!parsed||!ref.chapterWithinRange){problems.push("Uncheckable Bible reference: "+ref.text);continue}
  try{
   const passage=await lookupVerseText(ref.text);
   if(!passage){problems.push("World English Bible could not verify: "+ref.text);continue}
   refs.push({reference:ref.text,source:"World English Bible",verified:true});
   passages.push({reference:ref.text,text:passage});
  }catch{problems.push("Scripture source unavailable: "+ref.text)}
 }
 if(problems.length)return hold(article,problems,refs,passages.length>0);
 const key=process.env.BLOG_OPENAI_API_KEY;
 if(!key)return hold(article,["Independent editorial reviewer is not configured."],refs,true);
 try{
  const response=await fetch("https://api.openai.com/v1/responses",{
   method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},
   body:JSON.stringify({
    model:process.env.JUDAH_V5_REVIEW_MODEL||process.env.BLOG_AI_MODEL||"gpt-4.1-mini",store:false,
    max_output_tokens:900,
    instructions:"You are an INDEPENDENT final approval gate for an interdenominational Christian blog. These sourced Bible verses (WEB, public domain) are the ONLY externally verified Scripture evidence. Evaluate every biblical interpretation in the submitted article against the passage and context. If the evidence supplied is insufficient to validate claims, deny approval. Deny for disputed doctrinal conclusions presented as universal facts, unverifiable ministry/event claims, invented quotations/testimonies, sectarian attacks, coercive health/financial claims, repetitive filler or inaccurate SEO. The article must be original, fair, practically useful and suitable for autonomous publication without pastoral review. Never treat the previous AI review as proof. Respond ONLY with JSON {approved:boolean,checks:{scriptureSupported:boolean,contextResponsible:boolean,noUnverifiedClaims:boolean,nonControversial:boolean,originalAndClear:boolean,seoAccurate:boolean},issues:string[]}. Be conservative: uncertainty means false.",
    input:JSON.stringify({article,topic:job.topic,sourcedScripture:passages})
   }),signal:AbortSignal.timeout(25000),cache:"no-store"
  });
  if(!response.ok)return hold(article,["Independent reviewer HTTP "+response.status],refs,true);
  const payload=await response.json() as {output?:Array<{content?:Array<{type?:string;text?:string}>}>};
  const raw=(payload.output||[]).flatMap(o=>o.content||[]).filter(x=>x.type==="output_text").map(x=>x.text||"").join("\n").trim();
  const review=JSON.parse(raw.replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,"")) as {
   approved?:boolean;checks?:Record<string,unknown>;issues?:unknown;
  };
  const required=["scriptureSupported","contextResponsible","noUnverifiedClaims","nonControversial","originalAndClear","seoAccurate"];
  const allPass=review.approved===true&&required.every(k=>review.checks?.[k]===true)&&
   Array.isArray(review.issues)&&review.issues.length===0;
  if(!allPass){
   const issues=Array.isArray(review.issues)?review.issues.filter((x):x is string=>typeof x==="string").slice(0,5):[];
   return hold(article,issues.length?issues:["Independent review did not pass all mandatory safeguards."],refs,true,false);
  }
  return {version:"v5",decision:"eligible",reasons:[],references:refs,externalTextVerified:true,
   independentReviewPassed:true,contentHash:contentFingerprint(article),checkedAt:new Date().toISOString()};
 }catch{return hold(article,["Independent review unavailable or returned an invalid decision."],refs,true)}
}
