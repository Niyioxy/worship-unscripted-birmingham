import type {NextRequest} from "next/server";
import {blogBlocked,blogReply} from "@/lib/blog-manager";
import {inspectScriptureClaims} from "@/lib/judah-v4-quality";

export const runtime="nodejs";
export const dynamic="force-dynamic";

// Read-only assessment of unsaved editor text; no database updates or publication.
export async function POST(req:NextRequest){
 const blocked=blogBlocked(req,true);if(blocked)return blocked;
 const raw=await req.text();
 if(raw.length>45000)return blogReply({error:"Article too large for checking"},413);
 let parsed:unknown;
 try{parsed=JSON.parse(raw)}catch{return blogReply({error:"Invalid JSON"},400)}
 if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return blogReply({error:"Invalid request"},400);
 const body=(parsed as Record<string,unknown>).body;
 if(typeof body!=="string"||body.trim().length<20||body.length>40000)
  return blogReply({error:"Enter at least 20 characters of article text"},400);
 const findings=inspectScriptureClaims(body);
 return blogReply({ok:true,verdict:findings.critical.length?"needs_attention":"no_targeted_errors_detected",
  critical:findings.critical,advisory:findings.advisory,
  scope:"Targeted checks currently cover Psalm 42 attribution and Jeremiah 29:11 context. Other references, quotations and interpretations have NOT been independently verified.",
  checkedAt:new Date().toISOString()});
}
