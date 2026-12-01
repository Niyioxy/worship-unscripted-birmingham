import {createSign} from "node:crypto";
import {blogDb} from "@/lib/blog-manager";

/** Optional weekly, read-only Google Search Console query import.
 * Grant the service account read access to the exact property. Never log credentials.
 */
export function searchConsoleConfigured(){
 return Boolean(process.env.GSC_SERVICE_ACCOUNT_EMAIL&&process.env.GSC_SERVICE_ACCOUNT_PRIVATE_KEY&&process.env.GSC_PROPERTY_URL);
}
function encode(o:object){return Buffer.from(JSON.stringify(o)).toString("base64url")}
function dateUTC(daysBack:number){
 const d=new Date();d.setUTCDate(d.getUTCDate()-daysBack);return d.toISOString().slice(0,10);
}
async function googleToken(){
 const email=process.env.GSC_SERVICE_ACCOUNT_EMAIL!,key=process.env.GSC_SERVICE_ACCOUNT_PRIVATE_KEY!.replace(/\\n/g,"\n");
 const now=Math.floor(Date.now()/1000);
 const data=encode({alg:"RS256",typ:"JWT"})+"."+encode({iss:email,scope:"https://www.googleapis.com/auth/webmasters.readonly",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3000});
 const signer=createSign("RSA-SHA256");signer.update(data);signer.end();
 const jwt=data+"."+signer.sign(key).toString("base64url");
 const res=await fetch("https://oauth2.googleapis.com/token",{method:"POST",
  headers:{"Content-Type":"application/x-www-form-urlencoded"},
  body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:jwt}),
  signal:AbortSignal.timeout(8000),cache:"no-store"});
 if(!res.ok)throw Error("Search Console OAuth access failed (HTTP "+res.status+")");
 const payload=await res.json() as {access_token?:string};
 if(!payload.access_token)throw Error("Search Console did not issue access token");
 return payload.access_token;
}
export async function checkJudahSearchConsoleConnection(){
 if(!searchConsoleConfigured())return {connected:false,reason:"missing_configuration"};
 const property=process.env.GSC_PROPERTY_URL!;
 if(!property.startsWith("https://")&&!property.startsWith("sc-domain:"))
  return {connected:false,reason:"invalid_property"};
 try{
  const token=await googleToken();
  const url="https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(property);
  const res=await fetch(url,{headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(8000),cache:"no-store"});
  if(res.status===403||res.status===404)return {connected:false,reason:"property_access_denied"};
  if(!res.ok)return {connected:false,reason:"google_api_http_"+res.status};
  const info=await res.json() as {permissionLevel?:string;siteUrl?:string};
  if(!info.siteUrl||info.permissionLevel==="siteUnverifiedUser")return {connected:false,reason:"property_access_denied"};
  return {connected:true,reason:"ok",permissionLevel:info.permissionLevel||"unknown"};
 }catch{return {connected:false,reason:"oauth_or_network_error"}}
}
export async function syncJudahSearchQueries(){
 if(process.env.JUDAH_GSC_SYNC_ENABLED!=="true"||!searchConsoleConfigured())return {synced:false,rows:0};
 const db=blogDb();
 const recent=await db.query("SELECT max(imported_at) AS last_import FROM public.wu_blog_search_queries");
 const last=recent.rows[0]?.last_import as Date|null;
 if(last && Date.now()-new Date(last).getTime()<6*86400000)return {synced:false,rows:0};
 const property=process.env.GSC_PROPERTY_URL!;
 if(!property.startsWith("https://")&&!property.startsWith("sc-domain:"))throw Error("Invalid Search Console property format");
 const token=await googleToken();
 const startDate=dateUTC(31),endDate=dateUTC(3);
 const url="https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(property)+"/searchAnalytics/query";
 const res=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
  body:JSON.stringify({startDate,endDate,dimensions:["query"],type:"web",rowLimit:250}),
  signal:AbortSignal.timeout(9000),cache:"no-store"});
 if(!res.ok)throw Error("Search Console query report unavailable (HTTP "+res.status+")");
 const payload=await res.json() as {rows?:Array<{keys?:string[];clicks?:number;impressions?:number}>};
 let inserted=0;
 for(const row of (payload.rows||[]).slice(0,250)){
  const query=(row.keys?.[0]||"").trim().slice(0,200);
  if(query.length<3)continue;
  const clicks=Math.max(0,Math.floor(row.clicks||0)),impressions=Math.max(0,Math.floor(row.impressions||0));
  await db.query(`INSERT INTO public.wu_blog_search_queries(query,clicks,impressions,period_start,period_end,imported_at)
    VALUES($1,$2,$3,$4,$5,now())
    ON CONFLICT(query) DO UPDATE SET clicks=excluded.clicks,impressions=excluded.impressions,
    period_start=excluded.period_start,period_end=excluded.period_end,imported_at=now()`,[query,clicks,impressions,startDate,endDate]);
  inserted++;
 }
 return {synced:true,rows:inserted};
}
