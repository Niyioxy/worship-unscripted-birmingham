const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const ts=require("typescript");
const root=path.resolve(__dirname,"..");
const cache=new Map();
function load(file){
 if(cache.has(file))return cache.get(file).exports;
 const full=path.join(root,file);
 const js=ts.transpileModule(fs.readFileSync(full,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};cache.set(file,mod);
 const fn=new Function("require","module","exports",js);
 const resolve={
  "./judah-scripture-intelligence":"lib/judah-scripture-intelligence.ts",
  "./judah-v4-quality":"lib/judah-v4-quality.ts",
  "./blog-text":"lib/blog-text.ts"
 };
 fn(name=>name==="node:crypto"?require(name):resolve[name]?load(resolve[name]):(()=>{throw Error("Unexpected import "+name)})(),mod,mod.exports);
 return mod.exports;
}
const {autonomyEnabled,contentFingerprint,eligibleForAutomaticPublishing,auditAutonomousDraft}=load("lib/judah-v5-autonomy.ts");
const article={title:"Worship and Prayer",slug:"worship-and-prayer-77",excerpt:"Discover how daily prayer and worship help believers live in faith and care for their neighbours.",body:"Prayer and worship shape ordinary Christian life. ".repeat(40)};
const audit={version:"v5",decision:"eligible",reasons:[],references:[{reference:"John 4:23",source:"World English Bible",verified:true}],externalTextVerified:true,independentReviewPassed:true,contentHash:contentFingerprint(article),checkedAt:new Date().toISOString()};
const job={id:77,topic:"Worship and prayer",tone:"Warm and reflective",length:"medium",draft_due_at:"2026-12-19T00:00:00.000Z"};
test("Autonomous publication is disabled unless BOTH explicit switches are true",()=>{
 assert.equal(autonomyEnabled({}),false);
 assert.equal(autonomyEnabled({JUDAH_AUTO_PUBLISH_ENABLED:"true"}),false);
 assert.equal(autonomyEnabled({JUDAH_V5_AUTO_PUBLISH_ENABLED:"true"}),false);
 assert.equal(autonomyEnabled({JUDAH_AUTO_PUBLISH_ENABLED:"true",JUDAH_V5_AUTO_PUBLISH_ENABLED:"false"}),false);
 assert.equal(autonomyEnabled({JUDAH_AUTO_PUBLISH_ENABLED:"true",JUDAH_V5_AUTO_PUBLISH_ENABLED:"true"}),true);
});
test("Only exact unchanged audited article can pass release eligibility",()=>{
 assert.equal(eligibleForAutomaticPublishing(audit,article),true);
 assert.equal(eligibleForAutomaticPublishing(audit,{...article,body:article.body+" One more line."}),false);
 assert.equal(eligibleForAutomaticPublishing(audit,{...article,slug:"a-modified-url"}),false);
 assert.equal(eligibleForAutomaticPublishing({...audit,decision:"held"},article),false);
 assert.equal(eligibleForAutomaticPublishing({...audit,reasons:["Unverified"]},article),false);
 assert.equal(eligibleForAutomaticPublishing({...audit,externalTextVerified:false},article),false);
 assert.equal(eligibleForAutomaticPublishing({...audit,independentReviewPassed:false},article),false);
 assert.equal(eligibleForAutomaticPublishing({...audit,checkedAt:new Date(Date.now()-15*86400000).toISOString()},article),false);
 assert.equal(eligibleForAutomaticPublishing({...audit,references:[]},article),false);
 assert.equal(eligibleForAutomaticPublishing({...audit,references:[{reference:"John 4:23",source:"World English Bible",verified:false}]},article),false);
});
test("An article without source-checkable Scripture is held and requires no network access",async()=>{
 const result=await auditAutonomousDraft(job,article);
 assert.equal(result.decision,"held");
 assert.ok(result.reasons.some(x=>x.includes("one to four")));
 assert.equal(result.externalTextVerified,false);
});
test("Scheduler requires audited holding period and exact-content recheck",()=>{
 const src=fs.readFileSync(path.join(root,"lib/judah-blog-scheduler.ts"),"utf8");
 assert.match(src,/allowPublishing&&autonomyEnabled\(\)/);
 assert.match(src,/auto_publish_eligible_at <= now\(\)-interval '24 hours'/);
 assert.match(src,/eligibleForAutomaticPublishing\(row\.auto_publish_audit as V5Audit,current\)/);
 assert.match(src,/row\.auto_publish_content_hash!==contentFingerprint\(current\)/);
 assert.match(src,/storedArticle:BlogDraft=\{\.\.\.article,slug:slug\.slice\(0,120\)\}/);
});
test("Migration adds default-off audit controls without approving existing posts",()=>{
 const sql=fs.readFileSync(path.join(root,"db/migrations/017_judah_v5_autonomous_editor.sql"),"utf8");
 assert.match(sql,/auto_publish_eligible BOOLEAN NOT NULL DEFAULT FALSE/);
 assert.match(sql,/auto_publish_audit JSONB/);
});
