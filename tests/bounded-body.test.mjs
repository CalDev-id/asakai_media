import test from "node:test";
import assert from "node:assert/strict";
import { readBoundedBody, RequestTooLarge } from "../src/lib/bounded-body.ts";

test("accepts a normal bounded body", async () => {
  const request = new Request("http://localhost/upload", {method:"POST", body:"abc"});
  assert.equal(new TextDecoder().decode(await readBoundedBody(request,3)), "abc");
});
test("rejects oversized declared body before parsing", async () => {
  const request = new Request("http://localhost/upload", {method:"POST", body:"abc", headers:{"content-length":"1000"}});
  await assert.rejects(readBoundedBody(request,3), RequestTooLarge);
  assert.equal(request.bodyUsed,false);
});
test("rejects streamed body without content-length and cancels stream", async () => {
  let cancelled=false;
  const stream=new ReadableStream({pull(controller){controller.enqueue(new Uint8Array(4))},cancel(){cancelled=true}});
  const request=new Request("http://localhost/upload",{method:"POST",body:stream,duplex:"half"});
  await assert.rejects(readBoundedBody(request,5),RequestTooLarge);
  assert.equal(cancelled,true);
});
test("parses a normal multipart body after bounded read", async () => {
  const form=new FormData();form.append("file",new File(["test"],"example.png",{type:"image/png"}));form.append("altText","Example");
  const request=new Request("http://localhost/upload",{method:"POST",body:form});
  const body=await readBoundedBody(request,1024);
  const parsed=await new Response(body,{headers:{"Content-Type":request.headers.get("content-type")}}).formData();
  assert.equal(parsed.get("file").name,"example.png");
  assert.equal(await parsed.get("file").text(),"test");
  assert.equal(parsed.get("altText"),"Example");
});
