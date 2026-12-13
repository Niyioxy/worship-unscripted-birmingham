import {stripBlogHashes} from "./blog-text";
export type EditorialScores={biblicalGrounding:number;theologicalClarity:number;practicalRelevance:number;readability:number;seo:number};
export type EditorialReport={
 version:"v4";status:"review_ready"|"needs_attention";scores:EditorialScores;overall:number;
 issues:string[];scriptureReferences:string[];scriptureCheck:"human_verification_required";
 revisionCount:number;reviewedAt:string;
};
type Article={title:string;slug:string;excerpt:string;body:string};
const BOOKS=["Genesis","Exodus","Leviticus","Numbers","Deuteronomy","Joshua","Judges","Ruth",
"1 Samuel","2 Samuel","1 Kings","2 Kings","1 Chronicles","2 Chronicles","Ezra","Nehemiah","Esther",
"Job","Psalms?","Proverbs","Ecclesiastes","Song of (?:Songs|Solomon)","Isaiah","Jeremiah","Lamentations",
"Ezekiel","Daniel","Hosea","Joel","Amos","Obadiah","Jonah","Micah","Nahum","Habakkuk","Zephaniah",
"Haggai","Zechariah","Malachi","Matthew","Mark","Luke","John","Acts","Romans","1 Corinthians",
"2 Corinthians","Galatians","Ephesians","Philippians","Colossians","1 Thessalonians","2 Thessalonians",
"1 Timothy","2 Timothy","Titus","Philemon","Hebrews","James","1 Peter","2 Peter","1 John",
"2 John","3 John","Jude","Revelation"];
// Extract *candidates*, not theologically verified references. Verses and translations require a human check.
const referencePattern=new RegExp("\\b(?:"+BOOKS.join("|")+")\\s+\\d{1,3}(?::\\d{1,3}(?:[–-]\\d{1,3})?)?","gi");
// Curated attribution and context safeguards. These are explicit rules, not a full Bible text database.
// Avoid claiming all references/interpretations are independently verified.
export function inspectScriptureClaims(body:string):{critical:string[];advisory:string[]}{
 const critical:string[]=[];
 const advisory:string[]=[];
 const paragraphs=body.split(/\n\s*\n/);
 for(const paragraph of paragraphs){
  const david=/\b(?:King\s+)?David\b/i.test(paragraph);
  const psalm42=/\bPsalm\s+42\b/i.test(paragraph);
  // Flag when the prose links David to Psalm 42 as writer or as its speaker.
  if(david&&psalm42&&/(?:David[^.!?]{0,135}Psalm\s*42|Psalm\s*42[^.!?]{0,135}David)/i.test(paragraph)){
   critical.push("Psalm 42 is headed 'of the sons of Korah', not attributed to David. Correct the attribution and review the claim.");
  }
  if(/\bJeremiah\s+29\s*:\s*11\b/i.test(paragraph)){
   const context=/\b(exil(?:e|es)|Babylon|Israel|Judah|seventy years|original (?:audience|context)|first addressed|historical context)\b/i.test(paragraph);
   const personalised=/\b(?:plans? (?:for us|for you|for every believer)|guarantee(?:s|d)?|prosperity|good plans for us|your (?:personal )?future|our future)\b/i.test(paragraph);
   if(personalised&&!context)critical.push("Jeremiah 29:11 is applied as a direct personal promise without its exilic context. Explain the original audience or revise.");
   else if(!context)advisory.push("Jeremiah 29:11 appears without its exile context; verify the application before publication.");
  }
 }
 return {critical:Array.from(new Set(critical)),advisory:Array.from(new Set(advisory))};
}
function clamp(v:number){return Math.min(100,Math.max(0,Math.round(v)))}
function wordCount(s:string){return s.trim().split(/\s+/).filter(Boolean).length}
function repeatedParagraphs(body:string){const parts=body.split(/\n\s*\n/).map(s=>s.trim().toLowerCase()).filter(s=>s.length>80);return parts.length!==new Set(parts).size}
export function inspectEditorialDraft(article:Article,length:"short"|"medium"|"long",revisionCount=0):EditorialReport{
 const body=stripBlogHashes(article.body);
 const references=Array.from(new Set((body.match(referencePattern)||[]).map(x=>x.trim())));
 const count=wordCount(body);
 const minimum=length==="short"?170:length==="long"?500:280;
 const scriptureClaims=inspectScriptureClaims(body);
 const issues:string[]=[...scriptureClaims.critical,...scriptureClaims.advisory];
 if(count<minimum)issues.push("Article is shorter than the required minimum.");
 if(article.excerpt.length<90||article.excerpt.length>180)issues.push("SEO description should be 90–180 characters.");
 if(/#/.test(article.body))issues.push("Hashtag or Markdown heading symbol found.");
 if(repeatedParagraphs(body))issues.push("Duplicate long paragraphs detected.");
 if(!references.length)issues.push("No recognisable biblical references found; verify whether this article needs them.");
 if(!/[?]/.test(body.slice(-650)))issues.push("Consider ending with a specific reflective question.");
 if(!article.title||article.title.length>180)issues.push("Article title missing or too long.");
 const scores:EditorialScores={
  biblicalGrounding:clamp(75+(references.length>=2?15:references.length===1?5:-20)-scriptureClaims.critical.length*35),
  theologicalClarity:clamp(75-scriptureClaims.critical.length*20), // Advisory only, not a theological grade.
  practicalRelevance:clamp(70+(/[?]/.test(body.slice(-650))?10:0)),
  readability:clamp(88-(repeatedParagraphs(body)?20:0)),
  seo:clamp(85-(article.excerpt.length<90||article.excerpt.length>180?25:0))
 };
 const overall=Math.round(Object.values(scores).reduce((a,b)=>a+b,0)/5);
 const hardFail=scriptureClaims.critical.length>0||issues.some(s=>/shorter|SEO description|Duplicate|title missing/i.test(s));
 return {version:"v4",status:hardFail?"needs_attention":"review_ready",scores,overall,
  issues,scriptureReferences:references.slice(0,30),scriptureCheck:"human_verification_required",
  revisionCount,reviewedAt:new Date().toISOString()};
}
