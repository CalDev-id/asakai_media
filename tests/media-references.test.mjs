import test from "node:test";
import assert from "node:assert/strict";
import { collectMediaReferences, localMediaKey } from "../src/lib/media-references.ts";

const a="11111111-1111-4111-8111-111111111111.webp";
const b="22222222-2222-4222-8222-222222222222.png";
const c="33333333-3333-4333-8333-333333333333.jpg";
test("collect inline, local links and source URLs, deduplicated",()=>{
 const doc={type:"doc",content:[
 {type:"blockquote",content:[{type:"image",attrs:{src:"/media/assets/"+a}}]},
 {type:"image",attrs:{src:"/media/"+a}},
 {type:"paragraph",content:[{type:"text",marks:[{type:"link",attrs:{href:"https://media-api.asakai.id/media/"+b}}]}]}
 ]};
 assert.deepEqual(collectMediaReferences(doc,[{url:"https://asakai.id/media/assets/"+c},{url:"https://other.example/media/"+a}]),[a,b,c]);
});
test("external assets and non-media paths are not local",()=>{
 assert.equal(localMediaKey("https://evil.example/media/"+a),null);
 assert.equal(localMediaKey("/media/id/anime/"),null);
 assert.equal(localMediaKey("/media/assets/../../"+a),null);
 assert.equal(localMediaKey("/media/assets/"+a+"?v=1"),a);
});
test("unrecognized inline media fails closed",()=>{
 assert.throws(()=>collectMediaReferences({type:"doc",content:[{type:"image",attrs:{src:"/media/fake.webp"}}]}),/Gambar/);
});
