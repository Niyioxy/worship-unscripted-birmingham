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
function clamp(v:number){return Math.min(100,Math.max(0,Math.round(v)))}
function wordCount(s:string){return s.trim().split(/\s+/).filter(Boolean).length}
function repeatedParagraphs(body:string){const parts=body.split(/\n\s*\n/).map(s=>s.trim().toLowerCase()).filter(s=>s.length>80);return parts.length!==new Set(parts).size}
export function inspectEditorialDraft(article:Article,length:"short"|"medium"|"long",revisionCount=0):EditorialReport{
 const body=stripBlogHashes(article.body);
 const references=Array.from(new Set((body.match(referencePattern)||[]).map(x=>x.trim())));
 const count=wordCount(body);
 const minimum=length==="short"?170:length==="long"?500:280;
 const issues:string[]=[];
 if(count<minimum)issues.push("Article is shorter than the required minimum.");
 if(article.excerpt.length<90||article.excerpt.length>180)issues.push("SEO description should be 90–180 characters.");
 if(/#/.test(article.body))issues.push("Hashtag or Markdown heading symbol found.");
 if(repeatedParagraphs(body))issues.push("Duplicate long paragraphs detected.");
 if(!references.length)issues.push("No recognisable biblical references found; verify whether this article needs them.");
 if(!/[?]/.test(body.slice(-650)))issues.push("Consider ending with a specific reflective question.");
 if(!article.title||article.title.length>180)issues.push("Article title missing or too long.");
 const scores:EditorialScores={
  biblicalGrounding:clamp(75+(references.length>=2?15:references.length===1?5:-20)),
  theologicalClarity:75, // AI critique is advisory; actual theology requires human evaluation.
  practicalRelevance:clamp(70+(/[?]/.test(body.slice(-650))?10:0)),
  readability:clamp(88-(repeatedParagraphs(body)?20:0)),
  seo:clamp(85-(article.excerpt.length<90||article.excerpt.length>180?25:0))
 };
 const overall=Math.round(Object.values(scores).reduce((a,b)=>a+b,0)/5);
 const hardFail=issues.some(s=>/shorter|SEO description|Duplicate|title missing/i.test(s));
 return {version:"v4",status:hardFail?"needs_attention":"review_ready",scores,overall,
  issues,scriptureReferences:references.slice(0,30),scriptureCheck:"human_verification_required",
  revisionCount,reviewedAt:new Date().toISOString()};
}
