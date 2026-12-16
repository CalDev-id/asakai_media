import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { optimizeUploadImage, acquireImageUpload, UnsupportedUploadImage, InvalidUploadImage } from "../src/lib/optimize-upload-image.ts";
import { snapshotPublicationWindow } from "../src/lib/snapshot-window.ts";

test("new large static upload is smaller, orientation and aspect ratio preserved", async () => {
  const width = 2400, height = 1200;
  const pixels = Buffer.alloc(width * height * 3);
  for(let i=0;i<pixels.length;i++) pixels[i]=(i*17+Math.floor(i/(width*3))*5)%256;
  const input=await sharp(pixels,{raw:{width,height,channels:3}}).png({compressionLevel:0}).toBuffer();
  const result=await optimizeUploadImage(input);
  const meta=await sharp(result.buffer).metadata();
  assert.equal(result.mimeType,"image/webp");
  assert.equal(result.extension,"webp");
  assert.equal(meta.width,1920);
  assert.equal(meta.height,960);
  assert.ok(result.buffer.length<input.length);
});
test("transparent PNG keeps alpha; no image enlargement", async () => {
  const input=await sharp({create:{width:300,height:140,channels:4,background:{r:123,g:56,b:23,alpha:0.4}}}).png({compressionLevel:0}).toBuffer();
  const result=await optimizeUploadImage(input);
  const meta=await sharp(result.buffer).metadata();
  assert.equal(meta.width,300);
  assert.equal(meta.height,140);
  assert.ok(meta.hasAlpha);
  const raw=await sharp(result.buffer).ensureAlpha().raw().toBuffer();
  assert.ok(Math.abs(raw[3]-102)<=2);
});
test("EXIF rotation is reflected in compressed result", async () => {
  const input=await sharp({create:{width:800,height:400,channels:3,background:"orange"}}).jpeg({quality:100}).withMetadata({orientation:6}).toBuffer();
  const result=await optimizeUploadImage(input);
  const meta=await sharp(result.buffer).metadata();
  assert.equal(meta.width,400);
  assert.equal(meta.height,800);
  assert.ok(result.buffer.length<input.length);
});
test("efficient originals never grow and stored mime agrees with stored bytes", async () => {
  for (const format of ["jpeg","png","webp","avif"]) {
    const input=await sharp({create:{width:20,height:10,channels:3,background:"blue"}}).toFormat(format).toBuffer();
    const output=await optimizeUploadImage(input);
    assert.ok(output.buffer.length<=input.length);
    const actual=await sharp(output.buffer).metadata();
    assert.equal(actual.format,output.extension==="jpg"?"jpeg":output.extension==="avif"?"heif":output.extension);
  }
});
test("animated WebP is preserved byte for byte", async () => {
  const data=Buffer.alloc(16*32*4);
  data.fill(255,0,16*16*4);data.fill(128,16*16*4);
  const input=await sharp(data,{raw:{width:16,height:32,channels:4,pageHeight:16}}).webp({delay:[100,100],loop:0}).toBuffer();
  const meta=await sharp(input,{animated:true}).metadata();
  assert.equal(meta.pages,2);
  const output=await optimizeUploadImage(input);
  assert.deepEqual(output.buffer,input);
});
test("invalid format, malformed image and pixel bomb are rejected", async () => {
  await assert.rejects(optimizeUploadImage(Buffer.from("not an image")),UnsupportedUploadImage);
  await assert.rejects(optimizeUploadImage(Buffer.from([137,80,78,71,13,10,26,10])),InvalidUploadImage);
  const large=await sharp({create:{width:5000,height:4000,channels:3,background:"red"}}).png().toBuffer();
  await assert.rejects(optimizeUploadImage(large),InvalidUploadImage);
});
test("upload slots bounded and release is idempotent", () => {
  const a=acquireImageUpload(),b=acquireImageUpload();
  assert.ok(a&&b);assert.equal(acquireImageUpload(),null);
  a();a();
  const c=acquireImageUpload();assert.ok(c);assert.equal(acquireImageUpload(),null);
  c();b();
  const d=acquireImageUpload();assert.ok(d);d();
});
test("snapshot publication window is rolling 30 days including UTC boundaries", () => {
  const now=new Date("2026-12-16T01:00:00.000Z");
  const range=snapshotPublicationWindow(now);
  assert.equal(range.gte.toISOString(),"2026-11-16T01:00:00.000Z");
  assert.equal(range.lte.toISOString(),now.toISOString());
  assert.notEqual(range.lte,now);
});
