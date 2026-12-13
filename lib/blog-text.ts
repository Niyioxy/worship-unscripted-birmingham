/** Strip Markdown heading markers and social hashtags from blog content while keeping text readable. */
export function stripBlogHashes(value:string):string {
 return value
  .replace(/^\s{0,3}#{1,6}[ \t]+/gm,"")
  .replace(/#([\p{L}\p{N}_]+)/gu,"$1")
  .replace(/#{1,6}(?=\s|$)/gm,"")
  .replace(/\n{3,}/g,"\n\n");
}
/** Headings are stored as standalone paragraphs, not Markdown ## headings. */
export function isBlogHeading(paragraph:string,nextParagraph?:string):boolean {
 const p=paragraph.trim();
 return Boolean(nextParagraph && p.length>=6 && p.length<=95 &&
   !/[.!?:;,]$/.test(p) && !/\n/.test(p) &&
   p.split(/\s+/).length<=15);
}
