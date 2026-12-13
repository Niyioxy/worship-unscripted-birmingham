import {inspectScriptureClaims} from "./judah-v4-quality";

// Canonical chapter counts for the 66-book Protestant Bible.
// Chapter validation is mechanical; verse text and interpretation are not independently verified.
const BOOK_CHAPTERS:Record<string,number>={
 "Genesis":50,"Exodus":40,"Leviticus":27,"Numbers":36,"Deuteronomy":34,
 "Joshua":24,"Judges":21,"Ruth":4,"1 Samuel":31,"2 Samuel":24,"1 Kings":22,"2 Kings":25,
 "1 Chronicles":29,"2 Chronicles":36,"Ezra":10,"Nehemiah":13,"Esther":10,"Job":42,
 "Psalm":150,"Proverbs":31,"Ecclesiastes":12,"Song of Solomon":8,"Isaiah":66,"Jeremiah":52,
 "Lamentations":5,"Ezekiel":48,"Daniel":12,"Hosea":14,"Joel":3,"Amos":9,"Obadiah":1,
 "Jonah":4,"Micah":7,"Nahum":3,"Habakkuk":3,"Zephaniah":3,"Haggai":2,"Zechariah":14,
 "Malachi":4,"Matthew":28,"Mark":16,"Luke":24,"John":21,"Acts":28,"Romans":16,
 "1 Corinthians":16,"2 Corinthians":13,"Galatians":6,"Ephesians":6,"Philippians":4,
 "Colossians":4,"1 Thessalonians":5,"2 Thessalonians":3,"1 Timothy":6,"2 Timothy":4,
 "Titus":3,"Philemon":1,"Hebrews":13,"James":5,"1 Peter":5,"2 Peter":3,
 "1 John":5,"2 John":1,"3 John":1,"Jude":1,"Revelation":22
};
const namePattern=Object.keys(BOOK_CHAPTERS).concat(["Psalms","Song of Songs"])
 .sort((a,b)=>b.length-a.length)
 .map(x=>x.replace(/[-/\\^$*+?.()|[\]{}]/g,"\\$&")).join("|");
const referencePattern=new RegExp("(?:^|[^\\p{L}\\p{N}])("+namePattern+")\\s+(\\d{1,3})(?::(\\d{1,3})(?:[-–](\\d{1,3}))?)?","gimu");
export type ScriptureFinding={
 severity:"critical"|"advisory";
 category:"attribution"|"historical_context"|"reference_range";
 message:string;
 suggestedCorrection:string;
 citation?:string;
};
export type ScriptureIntelligenceResult={
 verdict:"needs_attention"|"no_targeted_errors_detected";
 findings:ScriptureFinding[];
 references:{text:string;chapterWithinRange:boolean;verseTextVerified:false}[];
 coverage:string;
 checkedAt:string;
};
function canonical(name:string){return name==="Psalms"?"Psalm":name==="Song of Songs"?"Song of Solomon":name}
export function checkScriptureIntelligence(body:string):ScriptureIntelligenceResult {
 const known=inspectScriptureClaims(body);
 const findings:ScriptureFinding[]=[];
 for(const message of known.critical){
  const isPsalm=message.includes("Psalm 42");
  findings.push({
   severity:"critical",category:isPsalm?"attribution":"historical_context",message,
   suggestedCorrection:isPsalm
    ?"The writer of Psalm 42, identified in the superscription with the sons of Korah, expresses anguish while longing for God's presence."
    :"Jeremiah 29:11 originally addresses God's people in exile in Babylon. Its assurance of God's faithfulness should not be presented as a guarantee of immediate comfort or success for every believer.",
   citation:isPsalm?"Psalm 42 superscription":"Jeremiah 29:1–14"
  });
 }
 for(const message of known.advisory){
  findings.push({
   severity:"advisory",category:"historical_context",message,
   suggestedCorrection:"Explain that Jeremiah 29:11 was spoken to the community in Babylonian exile, and distinguish its original promise from a present-day application.",
   citation:"Jeremiah 29:1–14"
  });
 }
 const references:ScriptureIntelligenceResult["references"]=[];
 for(const match of body.matchAll(referencePattern)){
  const name=canonical(match[1]),chapter=Number(match[2]),max=BOOK_CHAPTERS[name];
  const text=match[0].trim().replace(/^[^\p{L}\p{N}]+/u,"");
  const ok=Number.isInteger(chapter)&&chapter>=1&&chapter<=max;
  if(references.some(r=>r.text.toLowerCase()===text.toLowerCase()))continue;
  references.push({text,chapterWithinRange:ok,verseTextVerified:false});
  if(!ok)findings.push({
   severity:"critical",category:"reference_range",
   message:text+" cites a chapter outside the recognised range for "+name+" (1–"+max+").",
   suggestedCorrection:"Check the intended "+name+" reference. This book has "+max+" chapter"+(max===1?"":"s")+" in the 66-book Protestant canon.",
   citation:text
  });
 }
 return {verdict:findings.some(x=>x.severity==="critical")?"needs_attention":"no_targeted_errors_detected",
  findings,references:references.slice(0,40),
  coverage:"Checks recognised 66-book Protestant canon chapter ranges and selected attribution/context rules. It does not verify verse numbers, quotation wording, translations, authorship debates or the theological correctness of other claims. Human review is required.",
  checkedAt:new Date().toISOString()};
}
