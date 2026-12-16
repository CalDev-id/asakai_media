/* Disposable asakai_pages_test only. */
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import sharp from "sharp";
import { getPrismaClient } from "../src/lib/prisma.ts";

assert.equal(process.env.ASAKAI_PAGES_TEST,"1");
assert.equal(new URL(process.env.DATABASE_URL).hostname,"snapshot-db");
assert.equal(new URL(process.env.DATABASE_URL).pathname,"/asakai_pages_test");
const run=promisify(execFile);
const p=getPrismaClient();
const dir=await mkdtemp(join(tmpdir(),"asakai-pages-"));
const media=join(dir,"media");
await mkdir(media);
const timestamp=new Date(Date.now()-86400000);
const total=2601;
const pad=n=>String(n).padStart(5,"0");
const content={type:"doc",content:[{type:"paragraph",content:[{type:"text",text:"A published article for isolated snapshot pagination testing."}]}]};
let key;
async function exportTo(target) {
  return run("node_modules/.bin/tsx",["scripts/export-public-snapshot.ts",target],{
    env:{...process.env,MEDIA_STORAGE_DIR:media},timeout:180000,maxBuffer:1024*1024
  });
}
try {
  assert.equal(await p.post.count(),0);
  const author=await p.user.create({data:{name:"Pagination Fixture",email:"private@example.invalid",role:"SUPER_ADMIN"}});
  const category=await p.category.create({data:{key:"anime",translations:{create:[
    {locale:"id",name:"Anime",slug:"anime"},{locale:"en",name:"Anime",slug:"anime"}
  ]}}});
  key=randomUUID()+".png";
  const bytes=await sharp({create:{width:16,height:16,channels:3,background:"red"}}).png().toBuffer();
  await writeFile(join(media,key),bytes);
  const image=await p.mediaAsset.create({data:{storageKey:key,storedName:key,originalName:key,mimeType:"image/png",sizeBytes:bytes.length,createdById:author.id}});
  for(let start=0;start<total;start+=200) {
    const end=Math.min(total,start+200);
    const posts=[],translations=[];
    for(let i=start;i<end;i++){
      const id="post-"+pad(i);
      posts.push({id,authorId:author.id,categoryId:category.id,featuredImageId:image.id});
      for(const locale of ["id","en"]) {
        const slug=(i===0?"日本語":"article")+"-"+pad(i);
        translations.push({id:"translation-"+locale+"-"+pad(i),postId:id,locale,title:locale+" "+pad(i),slug,
          excerpt:"A test summary.",contentJson:content,status:"PUBLISHED",isSample:false,publishedAt:timestamp});
      }
    }
    await p.post.createMany({data:posts});
    await p.postTranslation.createMany({data:translations});
  }
  const first=join(dir,"first");
  const start=Date.now();
  const result=JSON.parse((await exportTo(first)).stdout);
  const manifest=JSON.parse(await readFile(join(first,"manifest.json"),"utf8"));
  assert.equal(result.translations,total*2);
  assert.equal(result.referencedImages,1);
  assert.equal(manifest.index.id.length,total);
  assert.equal(manifest.index.en.length,total);
  assert.equal(new Set(manifest.index.id.map(x=>x.slug)).size,total);
  assert.deepEqual(Object.keys(manifest.images),[key]);
  assert.equal((await readdir(join(first,"articles"))).length,total*2);
  assert.equal((await readdir(join(first,"assets"))).length,1);
  for(const locale of ["id","en"]){
    assert.equal(manifest.index[locale][0].slug,"日本語-00000");
    assert.equal(manifest.index[locale][total-1].slug,"article-"+pad(total-1));
    const entry=manifest.index[locale][50];
    const body=JSON.parse(await readFile(join(first,entry.object),"utf8"));
    assert.equal(body.alternates.id,"https://asakai.id/media/id/article/article-00050/");
    assert.equal(body.alternates.en,"https://asakai.id/media/en/article/article-00050/");
    assert.deepEqual(entry.alternates,body.alternates);
    assert.ok(!JSON.stringify(body).includes("private@example.invalid"));
  }
  await p.postTranslation.update({where:{id:"translation-id-00050"},data:{title:"Updated title"}});
  const second=join(dir,"second");
  await exportTo(second);
  const next=JSON.parse(await readFile(join(second,"manifest.json"),"utf8"));
  let changed=0;
  for(const locale of ["id","en"]) for(let i=0;i<total;i++)
    if(manifest.index[locale][i].object!==next.index[locale][i].object)changed++;
  assert.equal(changed,1);
  await writeFile(join(media,key),Buffer.from("bad"));
  const failed=join(dir,"failed");
  await assert.rejects(exportTo(failed));
  await assert.rejects(access(failed));
  assert.equal((await readdir(dir)).filter(x=>x.startsWith(".asakai-snapshot-")).length,0);
  assert.equal(await p.postTranslation.count(),total*2);
  console.log("PASS: "+result.translations+" translations across pages, equal timestamps, bilingual alternates, Unicode slug, shared image, one changed object and failed-export cleanup. First export "+(Date.now()-start)+" ms including checks and second export.");
} finally {await p.$disconnect();await rm(dir,{recursive:true,force:true});}
