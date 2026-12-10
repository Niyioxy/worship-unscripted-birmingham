import type {NextRequest} from "next/server";
import {blogBlocked,blogReply} from "@/lib/blog-manager";
import {searchConsoleConfigured,searchConsoleConfigurationStatus,checkJudahSearchConsoleConnection,syncJudahSearchQueries,getVercelIdentityToken} from "@/lib/judah-search-console";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const blocked=blogBlocked(req);if(blocked)return blocked;
 return blogReply({ok:true,configured:searchConsoleConfigured(),configuration:searchConsoleConfigurationStatus().fields,
  enabled:process.env.JUDAH_GSC_SYNC_ENABLED==="true",
  propertyConfigured:Boolean(process.env.GSC_PROPERTY_URL)});
}
export async function POST(req:NextRequest){
 const blocked=blogBlocked(req,true);if(blocked)return blocked;
 let input:unknown;try{input=await req.json()}catch{return blogReply({error:"Invalid request"},400)}
 const action=(input as {action?:unknown})?.action;
 if(action!=="test"&&action!=="sync")return blogReply({error:"Unknown action"},400);
 if(!searchConsoleConfigured())return blogReply({error:"The Google connection has missing or invalid Preview settings. See the readiness checklist below.",configuration:searchConsoleConfigurationStatus().fields},503);
 const oidcToken=getVercelIdentityToken(req.headers);
 const test=await checkJudahSearchConsoleConnection(oidcToken);
 if(!test.connected)return blogReply({ok:false,connected:false,reason:test.reason,error:
   test.reason==="property_access_denied"?"Service account does not have access to this exact Search Console property. Add it as a restricted user and verify GSC_PROPERTY_URL.":
   test.reason==="vercel_oidc_token_missing"?"Vercel OIDC token unavailable. Verify OIDC is enabled and redeploy Preview.":
   test.reason==="federation_denied"?"Google rejected the Vercel identity. Check issuer, provider audience and claim conditions.":
   test.reason==="impersonation_denied"?"Google denied service account impersonation. Verify the exact Vercel subject grant and IAM Credentials API.":
   "Search Console property check failed. Verify credentials and property."},502);
 if(action==="test")return blogReply({ok:true,connected:true,permissionLevel:test.permissionLevel});
 if(process.env.JUDAH_GSC_SYNC_ENABLED!=="true")return blogReply({error:"Turn on JUDAH_GSC_SYNC_ENABLED in Preview before importing metrics"},503);
 try{const result=await syncJudahSearchQueries(oidcToken);return blogReply({ok:true,connected:true,...result})}
 catch(e){return blogReply({error:e instanceof Error&&/HTTP \d{3}/.test(e.message)?e.message:"Search Console sync failed. Verify migration 015, API access and Google account configuration."},503)}
}
