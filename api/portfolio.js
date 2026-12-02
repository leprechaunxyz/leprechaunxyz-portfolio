const { buildHolding } = require("../lib/portfolio-core.cjs");
const RPCS=["https://mainnet.base.org","https://base-rpc.publicnode.com"];
async function callBatch(entries){
 let lastError;
 for(const rpc of RPCS){
  for(let attempt=0;attempt<3;attempt++){
   try{
    const r=await fetch(rpc,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(entries.map(x=>({jsonrpc:"2.0",id:x.id,method:"eth_call",params:[{to:x.to,data:x.data},"latest"]})))});
    if(r.status===429){lastError=new Error(rpc+" rate limited (429)");await new Promise(resolve=>setTimeout(resolve,250*Math.pow(2,attempt)));continue;}
    if(!r.ok)throw new Error(rpc+" returned HTTP "+r.status);
    const body=await r.json();
    if(!Array.isArray(body))throw new Error(rpc+" does not support JSON-RPC batch responses");
    const byId=new Map(body.map(x=>[x.id,x]));
    const limited=body.filter(x=>x.error&&/rate limit|429|too many requests/i.test(x.error.message||""));
    if(limited.length)throw new Error(rpc+" rate limited "+limited.length+" calls in batch");
    return entries.map(x=>{const result=byId.get(x.id);return {id:x.id,result:result?.result||null,error:result?.error||null};});
   }catch(e){lastError=e;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,200*Math.pow(2,attempt)));}
  }
 }
 throw lastError||new Error("Base RPC batch failed");
}
export default async function handler(req,res){
 res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Access-Control-Allow-Methods","GET,OPTIONS");res.setHeader("Cache-Control","no-store");
 if(req.method==="OPTIONS")return res.status(204).end();if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
 const address=String(req.query.address||"").trim();if(!/^0x[a-fA-F0-9]{40}$/.test(address))return res.status(400).json({error:"A valid EVM wallet address is required"});
 try{
  const ar=await fetch("https://api.coinbase.com/v1/tokenized-stocks?include_zero_supply=false&page_size=500");if(!ar.ok)throw new Error("Token registry unavailable: "+ar.status);
  const aj=await ar.json();let tokens=aj.tokens||[],page=aj.next_page_token,registryPages=1,registryComplete=true,registryError=null;
  for(let i=0;page&&i<10;i++){
   const u=new URL("https://api.coinbase.com/v1/tokenized-stocks");u.searchParams.set("include_zero_supply","false");u.searchParams.set("page_size","500");u.searchParams.set("page_token",page);
   try{const r=await fetch(u);if(!r.ok)throw new Error("Registry page returned "+r.status);const j=await r.json();tokens.push(...(j.tokens||[]));page=j.next_page_token;registryPages++;}catch(e){registryComplete=false;registryError=e.message;break;}
  }
  if(page&&registryPages>=11){registryComplete=false;registryError="Registry pagination limit reached";}
  const padded=address.slice(2).toLowerCase().padStart(64,"0"),results=[],failures=[];let successfulReads=0;
  const validTokens=[];
  for(const t of tokens){const tokenAddress=String(t.contract_address||"");if(!/^0x[a-fA-F0-9]{40}$/.test(tokenAddress)){failures.push({symbol:t.symbol||"Unknown",address:tokenAddress,reason:"Invalid registry contract address"});continue;}validTokens.push({token:t,address:tokenAddress});}
  for(let start=0;start<validTokens.length;start+=20){
   if(start>0)await new Promise(resolve=>setTimeout(resolve,800));
   const batch=validTokens.slice(start,start+20),requests=batch.map((x,i)=>({id:start+i+1,to:x.address,data:"0x70a08231"+padded}));
   let responses;
   try{responses=await callBatch(requests);}catch(e){for(const x of batch)failures.push({symbol:x.token.symbol||"Unknown",address:x.address,reason:e.message});continue;}
   const byId=new Map(responses.map(x=>[x.id,x.result]));
   for(let i=0;i<batch.length;i++){
    const x=batch[i],response=responses.find(r=>r.id===requests[i].id),raw=response?.result;
    try{if(response?.error)throw new Error(response.error.message||"Base RPC error");if(typeof raw!=="string"||!/^0x[0-9a-f]+$/i.test(raw))throw new Error("Invalid or missing balance result");successfulReads++;const holding=buildHolding(x.token,raw);if(holding)results.push(holding);}
    catch(e){failures.push({symbol:x.token.symbol||"Unknown",address:x.address,reason:e.message});}
   }
  }
  const holdings=results.filter(Boolean),failedReads=failures.length,scanComplete=registryComplete&&failedReads===0&&successfulReads===tokens.length;
  return res.status(200).json({address,chainId:8453,fetchedAt:new Date().toISOString(),registryCount:tokens.length,registryPages,registryComplete,registryError,scanComplete,scanStats:{tokensDiscovered:tokens.length,successfulReads,failedReads,holdingsFound:holdings.length},failures,holdings,source:"Coinbase Tokenized Stocks API + Base eth_call",valuationNote:"NAV is an issuer/Chainlink reference value, not an executable bid or ask. Values are withheld when the NAV timestamp is missing or older than 24 hours. A scan marked incomplete must not be interpreted as a zero-holdings result."});
 }catch(e){return res.status(502).json({error:"Portfolio scan failed",detail:e.message})}
}