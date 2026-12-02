const { buildHolding } = require("../lib/portfolio-core.cjs");
const RPC="https://mainnet.base.org";
async function call(id,to,data){const r=await fetch(RPC,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id,method:"eth_call",params:[{to,data},"latest"]})});if(!r.ok)throw new Error("Base RPC "+r.status);const j=await r.json();if(j.error)throw new Error(j.error.message||"Base RPC error");if(typeof j.result!=="string"||!/^0x[0-9a-f]+$/i.test(j.result))throw new Error("Invalid eth_call result");return j.result;}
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
  for(let start=0;start<tokens.length;start+=12){
   const batch=await Promise.all(tokens.slice(start,start+12).map(async(t,i)=>{
    const tokenAddress=String(t.contract_address||"");
    try{
     if(!/^0x[a-fA-F0-9]{40}$/.test(tokenAddress))throw new Error("Invalid registry contract address");
     const raw=await call(start+i+1,tokenAddress,"0x70a08231"+padded);
     successfulReads++;
     return buildHolding(t,raw);
    }catch(e){failures.push({symbol:t.symbol||"Unknown",address:tokenAddress,reason:e.message});return null;}
   }));
   results.push(...batch);
  }
  const holdings=results.filter(Boolean),failedReads=failures.length,scanComplete=registryComplete&&failedReads===0&&successfulReads===tokens.length;
  return res.status(200).json({address,chainId:8453,fetchedAt:new Date().toISOString(),registryCount:tokens.length,registryPages,registryComplete,registryError,scanComplete,scanStats:{tokensDiscovered:tokens.length,successfulReads,failedReads,holdingsFound:holdings.length},failures,holdings,source:"Coinbase Tokenized Stocks API + Base eth_call",valuationNote:"NAV is an issuer/Chainlink reference value, not an executable bid or ask. Values are withheld when the NAV timestamp is missing or older than 24 hours. A scan marked incomplete must not be interpreted as a zero-holdings result."});
 }catch(e){return res.status(502).json({error:"Portfolio scan failed",detail:e.message})}
}