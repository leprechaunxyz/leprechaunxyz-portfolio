import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require=createRequire(import.meta.url);
const {MULTICALL3,encodeAggregate3,decodeAggregate3}=require("../lib/multicall.cjs");
const word=n=>BigInt(n).toString(16).padStart(64,"0");
test("encodes aggregate3 with canonical Base Multicall3 address and selector",()=>{const data=encodeAggregate3([{target:"0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",callData:"0x70a08231"+"1".padStart(64,"0")},{target:"0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",callData:"0x70a08231"+"2".padStart(64,"0")}]);assert.equal(MULTICALL3,"0xca11bde05977b3631167028862be2a173976ca11");assert.ok(data.startsWith("0x82ad56cb"));assert.equal(data.length>2+8+64*4,true);});
test("decodes successful and reverted Multicall3 return values",()=>{const good=word(1)+word(64)+word(32)+word(123456),bad=word(0)+word(64)+word(0);const output="0x"+word(32)+word(2)+word(64)+word(192)+good+bad;const results=decodeAggregate3(output);assert.equal(results.length,2);assert.equal(results[0].success,true);assert.equal(results[0].returnData,"0x"+word(123456));assert.equal(results[1].success,false);});
test("rejects malformed targets, calldata and truncated responses",()=>{assert.throws(()=>encodeAggregate3([{target:"bad",callData:"0x"}]),/Invalid Multicall target/);assert.throws(()=>encodeAggregate3([{target:"0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",callData:"0x123"}]),/Invalid Multicall calldata/);assert.throws(()=>decodeAggregate3("0x1234"),/Truncated Multicall response/);});
