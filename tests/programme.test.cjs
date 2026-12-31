const test=require('node:test'),assert=require('node:assert/strict'),ts=require("typescript"),fs=require('node:fs');
const mod={};
new Function("exports",ts.transpile(fs.readFileSync('lib/programme.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(mod);
test("Every ASAPH format names the programme and invites people to explore plans",()=>{
 for(const platform of ["YouTube","YouTube Shorts","TikTok"]){
  const post=mod.asaphBrief("Beyond music",platform);
  for(const field of ['instructions','caption','endCard'])assert.match(post[field],/Worship Unscripted Birmingham/);
  assert.match(post.caption,/\/gatherings$/);
  assert.doesNotMatch(post.caption,/register now/i);
 }
 assert.notEqual(mod.gatheringThought("Beyond music"),mod.gatheringThought("Christmas hospitality"));
});
