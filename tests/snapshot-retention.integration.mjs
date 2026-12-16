/* Run ONLY against a fresh, isolated asakai_snapshot_test database. */
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
import { getPrismaClient } from "../src/lib/prisma.ts";

assert.equal(process.env.ASAKAI_SNAPSHOT_TEST,"1");
assert.equal(new URL(process.env.DATABASE_URL).hostname,"snapshot-db");
assert.equal(new URL(process.env.DATABASE_URL).pathname,"/asakai_snapshot_test");
const p=getPrismaClient();
const dir=await mkdtemp(join(tmpdir(),"snapshot-retention-"));
const media=join(dir,"media");
await mkdir(media);
try {
  assert.equal(await p.post.count(),0);
  assert.equal(await p.user.count(),0);
  const user=await p.user.create({data:{name:"Snapshot Fixture",email:"fixture@example.invalid",role:"SUPER_ADMIN"}});
  const category=await p.category.create({data:{key:"anime",translations:{create:[{locale:"id",name:"Anime",slug:"anime"},{locale:"en",name:"Anime",slug:"anime"}]}}});
  const bytes=await sharp({create:{width:16,height:16,channels:3,background:"red"}}).png().toBuffer();
  async function asset() {
    const storageKey=randomUUID()+".png";
    await writeFile(join(media,storageKey),bytes);
    return p.mediaAsset.create({data:{storageKey,storedName:storageKey,originalName:storageKey,mimeType:"image/png",sizeBytes:bytes.length,createdById:user.id}});
  }
  const shared=await asset(),oldImage=await asset(),unused=await asset(),recentOnly=await asset();
  const now=Date.now(),day=86400000;
  async function post(slug,age,image,{status="PUBLISHED",isSample=false,deleted=false,locales=["id"],embedded}={}) {
    const content=[{type:"paragraph",content:[{type:"text",text:"An isolated test article that verifies actual snapshot selection."}]}];
    if(embedded)content.push({type:"image",attrs:{src:"/media/"+embedded.storageKey}});
    return p.post.create({data:{authorId:user.id,categoryId:category.id,featuredImageId:image.id,deletedAt:deleted?new Date():null,translations:{create:locales.map(locale=>({locale,title:slug,slug,excerpt:"Fixture excerpt.",status,isSample,publishedAt:new Date(now-age*day),contentJson:{type:"doc",content}}))}}});
  }
  await post("recent",1,shared,{locales:["id","en"],embedded:recentOnly});
  await post("near-boundary",29.9,shared);
  await post("old-only",30.1,oldImage);
  await post("old-shared",31,shared);
  await post("future",-1,unused);
  await post("draft",1,unused,{status:"DRAFT"});
  await post("sample",1,unused,{isSample:true});
  await post("deleted",1,unused,{deleted:true});
  const before=await p.postTranslation.count();
  const output=join(dir,"snapshot");
  console.log(execFileSync("node_modules/.bin/tsx",["scripts/export-public-snapshot.ts",output],{env:{...process.env,MEDIA_STORAGE_DIR:media},encoding:"utf8"}));
  const manifest=JSON.parse(await readFile(join(output,"manifest.json"),"utf8"));
  assert.deepEqual(manifest.index.id.map(x=>x.slug).sort(),["near-boundary","recent"]);
  assert.deepEqual(manifest.index.en.map(x=>x.slug),["recent"]);
  assert.deepEqual(Object.keys(manifest.images).sort(),[shared.storageKey,recentOnly.storageKey].sort());
  for (const image of [shared,recentOnly]) {
    assert.equal(manifest.images[image.storageKey].expiresAt,new Date(now+29*day).toISOString());
  }
  assert.deepEqual((await readdir(join(output,"assets"))).sort(),[shared.storageKey,recentOnly.storageKey].sort());
  assert.equal(await p.postTranslation.count(),before);
  assert.equal(await p.mediaAsset.count(),4);
  assert.equal((await readdir(media)).length,4);
  console.log("PASS: 3 recent translations; old, draft, future, sample, deleted excluded; shared image and embedded image preserved; all original DB rows and files unchanged.");
} finally { await p.$disconnect();await rm(dir,{recursive:true,force:true}); }
