const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const ts=require("typescript");
const Module=require("node:module");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
function load(file){
 const full=path.join(root,file);
 const js=ts.transpileModule(fs.readFileSync(full,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 const fn=new Function("require","module","exports",js);
 fn((name)=>{if(name==="./blog-text")return load("lib/blog-text.ts");if(name==="./judah-v4-quality")return load("lib/judah-v4-quality.ts");throw new Error("Unexpected import: "+name)},mod,mod.exports);
 return mod.exports;
}
const {inspectEditorialDraft}=load("lib/judah-v4-quality.ts");
const {stripBlogHashes}=load("lib/blog-text.ts");
const longBody="Prayer is a daily response to God's grace. We can practise attentiveness in our working lives, help our neighbours, and grow through Scripture and honest fellowship. Romans 12:1 reminds believers to offer their bodies in worship. John 4:23-24 invites a deeper engagement with the Father through spirit and truth. ".repeat(15)+"What step will you take today?";
const article={title:"A Life of Worship",slug:"a-life-of-worship",excerpt:"Learn how prayer, daily faithfulness and community help Christians cultivate meaningful worship beyond Sunday gatherings.",body:longBody};
test("Scripture references are detected but never called verified",()=>{
 const r=inspectEditorialDraft(article,"medium");
 assert.equal(r.status,"review_ready");
 assert.equal(r.scriptureCheck,"human_verification_required");
 assert.ok(r.scriptureReferences.some(x=>x.includes("Romans 12:1")));
 assert.ok(r.scriptureReferences.some(x=>x.includes("John 4:23")));
});
test("Short, thin content is sent for revision",()=>{
 const r=inspectEditorialDraft({...article,body:"Prayer matters. Romans 12:1."},"medium");
 assert.equal(r.status,"needs_attention");
 assert.ok(r.issues.some(x=>x.includes("shorter")));
});
test("Repeating lengthy paragraphs is detected",()=>{
 const paragraph="Christians worship through prayer, service and Scripture while treating neighbours with care and seeking to honour God in the ordinary responsibilities of life.";
 const r=inspectEditorialDraft({...article,body:paragraph+"\n\n"+paragraph+"\n\n"+longBody},"medium");
 assert.equal(r.status,"needs_attention");
 assert.ok(r.issues.some(x=>x.includes("Duplicate")));
});
test("Hash symbols are removed without deleting the heading text",()=>{
 assert.equal(stripBlogHashes("## Worship in Everyday Life\n\n#Prayer and #Worship"),"Worship in Everyday Life\n\nPrayer and Worship");
});

test("Flag the incorrect attribution of Psalm 42 to King David",()=>{
 const body="Likewise, King David, especially in Psalm 42, expresses deep anguish yet still longs for God's presence.";
 const r=inspectEditorialDraft({...article,body:longBody+"\n\n"+body},"medium");
 assert.equal(r.status,"needs_attention");
 assert.ok(r.issues.some(x=>x.includes("sons of Korah")));
});
test("Do not flag a correctly attributed Psalm 42",()=>{
 const body="Psalm 42 is attributed in its superscription to the sons of Korah, and its writer describes longing for God.";
 const r=inspectEditorialDraft({...article,body:longBody+"\n\n"+body},"medium");
 assert.equal(r.status,"review_ready");
 assert.ok(!r.issues.some(x=>x.includes("not attributed to David")));
});
test("Flag a direct individual promise from Jeremiah 29:11 without exile context",()=>{
 const body="Jeremiah 29:11 guarantees God's good plans for us, so every believer can expect a comfortable future.";
 const r=inspectEditorialDraft({...article,body:longBody+"\n\n"+body},"medium");
 assert.equal(r.status,"needs_attention");
 assert.ok(r.issues.some(x=>x.includes("exilic context")));
});
test("Allow Jeremiah 29:11 with its original exilic context",()=>{
 const body="Jeremiah 29:11 was originally addressed to Judah in Babylonian exile, not as an unconditional guarantee of immediate comfort to everyone.";
 const r=inspectEditorialDraft({...article,body:longBody+"\n\n"+body},"medium");
 assert.equal(r.status,"review_ready");
 assert.ok(!r.issues.some(x=>x.includes("exilic context")));
});

const {checkScriptureIntelligence}=load("lib/judah-scripture-intelligence.ts");
test("Detects Psalm 42 attribution and proposes a correction",()=>{
 const r=checkScriptureIntelligence("King David, especially in Psalm 42, expresses deep anguish.");
 assert.equal(r.verdict,"needs_attention");
 assert.ok(r.findings.some(f=>f.category==="attribution"&&f.suggestedCorrection.includes("sons of Korah")));
});
test("Detects chapters beyond the canon limit without claiming verse verification",()=>{
 const r=checkScriptureIntelligence("John 25:1 and Romans 12:1 are cited here.");
 assert.ok(r.findings.some(f=>f.category==="reference_range"&&f.message.includes("John 25:1")));
 assert.ok(r.references.some(f=>f.text==="Romans 12:1"&&f.chapterWithinRange&&!f.verseTextVerified));
});
test("Contextualised Jeremiah passage is not rejected",()=>{
 const r=checkScriptureIntelligence("Jeremiah 29:11 was addressed to Judah in Babylonian exile, not as a universal personal guarantee.");
 assert.equal(r.verdict,"no_targeted_errors_detected");
});
test("Rechecking corrected wording clears specific attribution finding",()=>{
 const before=checkScriptureIntelligence("King David wrote Psalm 42 while struggling.");
 const after=checkScriptureIntelligence("Psalm 42 is attributed to the sons of Korah, and its writer describes anguish.");
 assert.ok(before.findings.some(f=>f.category==="attribution"));
 assert.ok(!after.findings.some(f=>f.category==="attribution"));
});

test("Manual JUDAH runs cannot publish, while authenticated cron can",()=>{
 const scheduler=fs.readFileSync(path.join(root,"lib/judah-blog-scheduler.ts"),"utf8");
 const admin=fs.readFileSync(path.join(root,"app/api/blog-admin/schedule/route.ts"),"utf8");
 const cron=fs.readFileSync(path.join(root,"app/api/cron/judah-blog/route.ts"),"utf8");
 assert.match(scheduler,/runJudahBlogSchedule\(oidcToken:string,allowPublishing=false\)/);
 assert.match(scheduler,/allowPublishing&&process\.env\.JUDAH_AUTO_PUBLISH_ENABLED==="true"\?await db\.query/);
 assert.match(admin,/runJudahBlogSchedule\(getVercelIdentityToken\(req\.headers\)\)/);
 assert.match(cron,/runJudahBlogSchedule\(getVercelIdentityToken\(req\.headers\),true\)/);
});
test("Saving a draft invalidates any previously approved scheduled publication",()=>{
 const route=fs.readFileSync(path.join(root,"app/api/blog-admin/posts/route.ts"),"utf8");
 const save=route.slice(route.indexOf('if(action==="save")'),route.indexOf('if(action==="publish")'));
 assert.match(save,/scheduled_publish_at=NULL,scheduled_approved_at=NULL/);
 assert.match(save,/WHERE id=\$1 AND status='draft'/);
});

test("Cron publishing additionally requires an explicit independent environment flag",()=>{
 const scheduler=fs.readFileSync(path.join(root,"lib/judah-blog-scheduler.ts"),"utf8");
 assert.match(scheduler,/allowPublishing&&process\.env\.JUDAH_AUTO_PUBLISH_ENABLED==="true"\?await db\.query/);
 assert.match(scheduler,/scheduled_approved_at IS NOT NULL/);
});
test("Production preflight is authenticated, read-only and reports the publication queue",()=>{
 const route=fs.readFileSync(path.join(root,"app/api/blog-admin/preflight/route.ts"),"utf8");
 assert.match(route,/blogBlocked\(req\)/);
 assert.match(route,/pendingApprovedPosts/);
 assert.match(route,/overdueApprovedPosts/);
 assert.match(route,/v4MigrationReady/);
 assert.match(route,/JUDAH_AUTO_PUBLISH_ENABLED/);
 assert.doesNotMatch(route,/db\.query\(\s*`?(?:INSERT|UPDATE|DELETE|ALTER)/i);
});
