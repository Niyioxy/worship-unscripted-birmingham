import type {NextRequest} from "next/server";
import {blogBlocked,blogReply} from "@/lib/blog-manager";
import {checkScriptureIntelligence} from "@/lib/judah-scripture-intelligence";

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
 const result=checkScriptureIntelligence(body);
 return blogReply({ok:true,...result,
  critical:result.findings.filter(item=>item.severity==="critical").map(item=>item.message),
  advisory:result.findings.filter(item=>item.severity==="advisory").map(item=>item.message),
  scope:result.coverage});
}
