/* Only run in disposable asakai_gc_test with an isolated media mount. */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile, access } from "node:fs/promises";
import sharp from "sharp";
import { getPrismaClient } from "../src/lib/prisma.ts";
import { saveArticleRecord } from "../src/lib/article-service.ts";

assert.equal(new URL(process.env.DATABASE_URL).hostname,"gc-db");
assert.equal(new URL(process.env.DATABASE_URL).pathname,"/asakai_gc_test");
assert.equal(process.env.ASAKAI_GC_TEST,"1");
const p=getPrismaClient();
const mode=process.argv[2];
const dir="/drill";
const article=(title,slug,keys=[],sourceKey=null)=>({
 title,slug,excerpt:"A fixture excerpt for the isolated media retention test.",
 contentJson:{type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"This isolated test article contains enough text to validate publication correctly."}]},...keys.map(k=>({type:"image",attrs:{src:"/media/assets/"+k}}))]},
 sources:sourceKey?[{label:"Image link",url:"https://asakai.id/media/assets/"+sourceKey}]:[],
});
async function save(state,slug,keys,featured=state.assets.fresh.id){
 return saveArticleRecord(state.userId,{categoryKey:"anime",featuredImageId:featured,translations:{id:article(slug,slug,keys)}});
}
try {
 if(mode==="initial"){
  assert.equal(await p.user.count(),0);
  const user=await p.user.create({data:{name:"GC Fixture",email:"gc@example.invalid",role:"SUPER_ADMIN"}});
  const category=await p.category.create({data:{key:"anime",translations:{create:[{locale:"id",name:"Anime",slug:"anime"},{locale:"en",name:"Anime",slug:"anime"}]}}});
  const bytes=await sharp({create:{width:16,height:16,channels:3,background:"red"}}).png().toBuffer();
  const assets={};
  for(const label of ["featured","idInline","enInline","draft","sample","deleted","source","settings","metadata","orphan","race","missingBackup","corruptBackup","fresh"]){
   const key=randomUUID()+".png";
   await writeFile(dir+"/media/"+key,bytes);
   assets[label]=await p.mediaAsset.create({data:{storageKey:key,storedName:key,originalName:key,mimeType:"image/png",sizeBytes:bytes.length,createdById:user.id,createdAt:new Date(Date.now()-(label==="fresh"?1:8)*86400000)}});
  }
  const state={userId:user.id,assets};
  const a=assets;
  const valid=await saveArticleRecord(user.id,{categoryKey:"anime",featuredImageId:a.featured.id,translations:{
   id:article("Valid ID","valid-id",[a.idInline.storageKey],a.source.storageKey),
   en:{...article("Valid EN","valid-en",[a.enInline.storageKey]),excerpt:"Keep "+a.metadata.storageKey},
  }});
  assert.equal(valid.ok,true,valid.error);
  for(const [label,status,isSample,deleted] of [["draft","DRAFT",false,false],["sample","PUBLISHED",true,false],["deleted","PUBLISHED",false,true]]){
   const data=article(label,label,[a[label].storageKey]);
   await p.post.create({data:{authorId:user.id,categoryId:category.id,deletedAt:deleted?new Date():null,translations:{create:{locale:"id",...data,status,isSample,publishedAt:new Date()}}}});
  }
  await p.siteSetting.create({data:{key:"gc-fixture",value:{image:"/media/"+a.settings.storageKey}}});
  const before=await p.post.count();
  const bad=await save(state,"invalid-inline",[randomUUID()+".png"]);
  assert.equal(bad.ok,false);assert.match(bad.error,/Gambar di dalam artikel/);
  const badFeatured=await save(state,"invalid-featured",[],randomUUID());
  assert.equal(badFeatured.ok,false);assert.match(badFeatured.error,/Gambar utama/);
  assert.equal(await p.post.count(),before);
  await writeFile(dir+"/fixture.json",JSON.stringify(state));
  console.log("PASS: valid bilingual article; invalid inline and featured assets rejected without partial article.");
 } else {
  const state=JSON.parse(await readFile(dir+"/fixture.json","utf8"));
  if(mode==="publish-race"){
   const result=await save(state,"race-published",[state.assets.race.storageKey]);
   assert.equal(result.ok,true,result.error);
   console.log("PASS: previously unused image successfully published.");
  } else if(mode==="check-after"){
   for(const [label,a] of Object.entries(state.assets)){
    const row=await p.mediaAsset.findUnique({where:{id:a.id}});
    if(label==="orphan"){assert.equal(row,null);await assert.rejects(access(dir+"/media/"+a.storageKey));}
    else {assert.ok(row,label);await access(dir+"/media/"+a.storageKey);}
   }
   const count=await p.post.count();
   const bad=await save(state,"deleted-image",[state.assets.orphan.storageKey]);
   assert.equal(bad.ok,false);assert.equal(await p.post.count(),count);
   console.log("PASS: only backed-up old orphan deleted. All 13 other assets, including ID/EN, draft, sample, deleted-post, linked, settings, fresh and unverified assets remain. Republishing the removed key is rejected.");
  } else throw new Error("invalid fixture mode");
 }
} finally {await p.$disconnect();}
