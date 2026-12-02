import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { normalizeMarketPairs } = require("../lib/market-core.cjs");
const A="0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const B="0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const pair=(overrides={})=>({chainId:"base",baseToken:{address:A,symbol:"WETH"},quoteToken:{address:B,symbol:"STOCK"},priceUsd:"2000",priceNative:"0.001",priceChange:{h24:2.5},liquidity:{usd:100000},volume:{h24:25000},fdv:500000,pairAddress:"0xpair",dexId:"uniswap",url:"https://dex.example/pair",...overrides});
test("matches a requested base-side token and preserves source market fields",()=>{
 const [p]=normalizeMarketPairs([pair()],[A],"2026-12-02T00:00:00.000Z");
 assert.equal(p.address,A);assert.equal(p.priceUsd,2000);assert.equal(p.priceChange24h,2.5);assert.equal(p.tokenSide,"base");assert.equal(p.liquidityUsd,100000);
});
test("derives quote-side USD price but never fabricates quote-side 24h change",()=>{
 const [p]=normalizeMarketPairs([pair()],[B],"2026-12-02T00:00:00.000Z");
 assert.equal(p.address,B);assert.equal(p.priceUsd,2000000);assert.equal(p.priceChange24h,null);assert.equal(p.priceChangeBasis,"unavailable_for_quote_side");assert.equal(p.tokenSide,"quote");
});
test("ignores non-Base pairs and unrequested tokens",()=>{
 assert.deepEqual(normalizeMarketPairs([pair({chainId:"ethereum"})],[A]),[]);
 assert.deepEqual(normalizeMarketPairs([pair()],[ "0xcccccccccccccccccccccccccccccccccccccccc"]),[]);
});
test("withholds quote price when native ratio is missing, zero or invalid",()=>{
 for(const priceNative of [null,"0","not-a-number"]){const [p]=normalizeMarketPairs([pair({priceNative})],[B]);assert.equal(p.priceUsd,null);assert.equal(p.priceChange24h,null);}
});
test("withholds invalid or non-positive base prices",()=>{
 for(const priceUsd of [null,"0","NaN"]){const out=normalizeMarketPairs([pair({priceUsd})],[A,B]);assert.equal(out[0].priceUsd,null);assert.equal(out[1].priceUsd,null);}
});
