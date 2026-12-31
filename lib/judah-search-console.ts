import {blogDb} from "@/lib/blog-manager";

/**
 * Vercel OIDC -> Google Security Token Service -> service account impersonation.
 * This uses no permanent Google service-account private key.
 *
 * Tokens must originate from the current Vercel invocation (x-vercel-oidc-token
 * provided to the request by Vercel) and are validated by Google STS against the
 * configured workload provider, audience and attribute conditions.
 */
const SERVICE_ACCOUNT="judah-seo-agent@worship-unscripted-judah-seo.iam.gserviceaccount.com";
const GOOGLE_SCOPE="https://www.googleapis.com/auth/webmasters.readonly";
function federationDetails(){
 const number=(process.env.GSC_WIF_PROJECT_NUMBER||"").trim();
 const pool=(process.env.GSC_WIF_POOL_ID||"").trim();
 const provider=(process.env.GSC_WIF_PROVIDER_ID||"").trim();
 const service=(process.env.GSC_SERVICE_ACCOUNT_EMAIL||SERVICE_ACCOUNT).trim();
 if(!/^\d{6,20}$/.test(number)||!/^[a-z][a-z0-9-]{3,31}$/.test(pool)||
  !/^[a-z][a-z0-9-]{3,31}$/.test(provider)||
  !/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.iam\.gserviceaccount\.com$/.test(service))
  throw Error("Incomplete federation identifiers");
 const audience=`//iam.googleapis.com/projects/${number}/locations/global/workloadIdentityPools/${pool}/providers/${provider}`;
 return {audience,service};
}
export function searchConsoleConfigurationStatus(){
 const number=(process.env.GSC_WIF_PROJECT_NUMBER||"").trim();
 const pool=(process.env.GSC_WIF_POOL_ID||"").trim();
 const provider=(process.env.GSC_WIF_PROVIDER_ID||"").trim();
 const service=(process.env.GSC_SERVICE_ACCOUNT_EMAIL||SERVICE_ACCOUNT).trim();
 const property=(process.env.GSC_PROPERTY_URL||"").trim();
 const fields={
  projectNumber:/^\d{6,20}$/.test(number),
  poolId:/^[a-z][a-z0-9-]{3,31}$/.test(pool),
  providerId:/^[a-z][a-z0-9-]{3,31}$/.test(provider),
  serviceAccount:/^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+\.iam\.gserviceaccount\.com$/.test(service),
  searchProperty:property.startsWith("https://")||property.startsWith("sc-domain:")
 };
 return {configured:Object.values(fields).every(Boolean),fields};
}
export function searchConsoleConfigured(){
 try{federationDetails();return Boolean(process.env.GSC_PROPERTY_URL)}catch{return false}
}
export function getVercelIdentityToken(headers:Headers){
 // On deployed Vercel Functions this header is populated from the signed OIDC identity.
 // No user-supplied token is trusted; Google STS verifies signature, issuer and subject.
 return (headers.get("x-vercel-oidc-token")||"").trim();
}
async function googleToken(oidcToken:string){
 if(!oidcToken||oidcToken.split(".").length!==3)throw Error("Vercel OIDC identity token unavailable");
 const {audience,service}=federationDetails();
 const stsResponse=await fetch("https://sts.googleapis.com/v1/token",{
  method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({
   audience,grantType:"urn:ietf:params:oauth:grant-type:token-exchange",
   requestedTokenType:"urn:ietf:params:oauth:token-type:access_token",
   subjectTokenType:"urn:ietf:params:oauth:token-type:jwt",
   subjectToken:oidcToken,scope:"https://www.googleapis.com/auth/cloud-platform"
  }),signal:AbortSignal.timeout(9000),cache:"no-store"
 });
 if(!stsResponse.ok)throw Error("Google federation rejected Vercel identity (HTTP "+stsResponse.status+")");
 const sts=await stsResponse.json() as {access_token?:string};
 if(!sts.access_token)throw Error("Federation returned no access token");
 const impersonationUrl="https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/"+encodeURIComponent(service)+":generateAccessToken";
 const impResponse=await fetch(impersonationUrl,{
  method:"POST",headers:{Authorization:"Bearer "+sts.access_token,"Content-Type":"application/json"},
  body:JSON.stringify({scope:[GOOGLE_SCOPE],lifetime:"1200s"}),
  signal:AbortSignal.timeout(9000),cache:"no-store"
 });
 if(!impResponse.ok)throw Error("Google service account impersonation denied (HTTP "+impResponse.status+")");
 const imp=await impResponse.json() as {accessToken?:string};
 if(!imp.accessToken)throw Error("Google impersonation returned no access token");
 return imp.accessToken;
}
function verifiedProperty(){
 const property=(process.env.GSC_PROPERTY_URL||"").trim();
 if(!property.startsWith("https://")&&!property.startsWith("sc-domain:"))throw Error("Invalid Search Console property format");
 return property;
}
export async function checkJudahSearchConsoleConnection(oidcToken:string){
 if(!searchConsoleConfigured())return {connected:false,reason:"missing_configuration"};
 let property:string;
 try{property=verifiedProperty()}catch{return {connected:false,reason:"invalid_property"}}
 try{
  const token=await googleToken(oidcToken);
  const url="https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(property);
  const res=await fetch(url,{headers:{Authorization:"Bearer "+token},
   signal:AbortSignal.timeout(8000),cache:"no-store"});
  if(res.status===403||res.status===404)return {connected:false,reason:"property_access_denied"};
  if(!res.ok)return {connected:false,reason:"google_api_http_"+res.status};
  const info=await res.json() as {permissionLevel?:string;siteUrl?:string};
  if(!info.siteUrl||info.permissionLevel==="siteUnverifiedUser")return {connected:false,reason:"property_access_denied"};
  return {connected:true,reason:"ok",permissionLevel:info.permissionLevel||"unknown"};
 }catch(e){
  const message=e instanceof Error?e.message:"unknown";
  if(message.includes("identity token unavailable"))return {connected:false,reason:"vercel_oidc_token_missing"};
  if(message.includes("federation rejected"))return {connected:false,reason:"federation_denied"};
  if(message.includes("impersonation denied"))return {connected:false,reason:"impersonation_denied"};
  return {connected:false,reason:"google_auth_or_network_error"};
 }
}
function dateUTC(daysBack:number){
 const d=new Date();d.setUTCDate(d.getUTCDate()-daysBack);return d.toISOString().slice(0,10);
}
export async function syncJudahSearchQueries(oidcToken:string){
 if(process.env.JUDAH_GSC_SYNC_ENABLED!=="true"||!searchConsoleConfigured())return {synced:false,rows:0};
 const db=blogDb();
 const recent=await db.query("SELECT max(imported_at) AS last_import FROM public.wu_blog_search_queries");
 const last=recent.rows[0]?.last_import as Date|null;
 if(last&&Date.now()-new Date(last).getTime()<6*86400000)return {synced:false,rows:0};
 const property=verifiedProperty(),token=await googleToken(oidcToken);
 const startDate=dateUTC(31),endDate=dateUTC(3);
 const url="https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(property)+"/searchAnalytics/query";
 const res=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
  body:JSON.stringify({startDate,endDate,dimensions:["query"],type:"web",rowLimit:250}),
  signal:AbortSignal.timeout(9000),cache:"no-store"});
 if(!res.ok)throw Error("Search Console query report unavailable (HTTP "+res.status+")");
 const payload=await res.json() as {rows?:Array<{keys?:string[];clicks?:number;impressions?:number}>};
 let imported=0;
 for(const row of (payload.rows||[]).slice(0,250)){
  const query=(row.keys?.[0]||"").trim().slice(0,200);
  if(query.length<3)continue;
  const clicks=Math.max(0,Math.floor(row.clicks||0));
  const impressions=Math.max(0,Math.floor(row.impressions||0));
  await db.query(`INSERT INTO public.wu_blog_search_queries(query,clicks,impressions,period_start,period_end,imported_at)
    VALUES($1,$2,$3,$4,$5,now())
    ON CONFLICT(query) DO UPDATE SET clicks=excluded.clicks,impressions=excluded.impressions,
    period_start=excluded.period_start,period_end=excluded.period_end,imported_at=now()`,[query,clicks,impressions,startDate,endDate]);
  imported++;
 }
 return {synced:true,rows:imported};
}


// Fetch page-day totals independently of the keyword planner and its weekly cache.
export async function judahArticleSearch(oidcToken:string,startDate:string,endDate:string){
 const rows:import("./blog-metrics").SearchDay[]=[];
 if(process.env.JUDAH_GSC_SYNC_ENABLED!=="true"||!searchConsoleConfigured())return {rows,status:"disabled" as const};
 try{
 const property=verifiedProperty(),token=await googleToken(oidcToken);
 const url="https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(property)+"/searchAnalytics/query";
 const res=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
 body:JSON.stringify({startDate,endDate,dimensions:["page","date"],type:"web",rowLimit:25000,
 dimensionFilterGroups:[{filters:[{dimension:"page",operator:"contains",expression:"/blog/"}]}]}),
 signal:AbortSignal.timeout(9000),cache:"no-store"});
 if(!res.ok)throw Error();
 const data=await res.json() as {rows?:{keys:string[];clicks:number;impressions:number;position:number}[]};
 for(const row of data.rows||[]){
 const path=new URL(row.keys[0]).pathname;
 const match=path.match(/^\/blog\/([a-z0-9-]+)\/?$/);
 if(match)rows.push({slug:match[1],day:row.keys[1],clicks:row.clicks,impressions:row.impressions,position:row.position})
 }
 return {rows,status:data.rows?.length===25000?"limited" as const:"ready" as const}
 }catch{return {rows:[],status:"unavailable" as const}}
}
