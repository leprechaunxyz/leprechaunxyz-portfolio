import portfolioCore from "../lib/portfolio-core.cjs";
import multicall from "../lib/multicall.cjs";
const { buildHolding } = portfolioCore;
const { MULTICALL3, encodeAggregate3, decodeAggregate3 } = multicall;
const RPCS=["https://mainnet.base.org","https://base-rpc.publicnode.com"];
async function readBalances(calls){
 let lastError;
 const data=encodeAggregate3(calls);
 for(const rpc of RPCS){
  for(let attempt=0;attempt<3;attempt++){
   try{
    const r=await fetch(rpc,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"eth_call",params:[{to:MULTICALL3,data},"latest"]})});
    if(r.status===429){lastError=new Error(rpc+" rate limited (429)");await new Promise(resolve=>setTimeout(resolve,300*Math.pow(2,attempt)));continue;}
    if(!r.ok)throw new Error(rpc+" returned HTTP "+r.status);
    const j=await r.json();if(j.error)throw new Error(j.error.message||"Base Multicall RPC error");
    return decodeAggregate3(j.result);
   }catch(e){lastError=e;if(attempt<2)await new Promise(resolve=>setTimeout(resolve,250*Math.pow(2,attempt)));}
  }
 }
 throw lastError||new Error("Base Multicall request failed");
}
export default async function handler(req,res){
 res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Access-Control-Allow-Methods","GET,OPTIONS");res.setHeader("Cache-Control","no-store");
 if(req.method==="OPTIONS")return res.status(204).end();if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
 const address=String(req.query.address||"").trim();if(!/^0x[a-fA-F0-9]{40}$/.test(address))return res.status(400).json({error:"A valid EVM wallet address is required"});
 try{
  const ar=await fetch("https://api.coinbase.com/v1/tokenized-stocks?include_zero_supply=false&page_size=500");if(!ar.ok)throw new Error("Token registry unavailable: "+ar.status);
  const aj=await ar.json();let tokens=aj.tokens||[],page=aj.next_page_token,registryPages=1,registryComplete=true,registryError=null;
  for(let i=0;page&&i<10;i++){const u=new URL("https://api.coinbase.com/v1/tokenized-stocks");u.searchParams.set("include_zero_supply","false");u.searchParams.set("page_size","500");u.searchParams.set("page_token",page);try{const r=await fetch(u);if(!r.ok)throw new Error("Registry page returned "+r.status);const j=await r.json();tokens.push(...(j.tokens||[]));page=j.next_page_token;registryPages++;}catch(e){registryComplete=false;registryError=e.message;break;}}
  if(page&&registryPages>=11){registryComplete=false;registryError="Registry pagination limit reached";}
  const padded=address.slice(2).toLowerCase().padStart(64,"0"),valid=[],failures=[],results=[];let successfulReads=0;
  for(const token of tokens){const tokenAddress=String(token.contract_address||"");if(!/^0x[a-fA-F0-9]{40}$/.test(tokenAddress)){failures.push({symbol:token.symbol||"Unknown",address:tokenAddress,reason:"Invalid registry contract address"});continue;}valid.push({token,address:tokenAddress});}
  if(valid.length){
   try{
    const responses=await readBalances(valid.map(x=>({target:x.address,callData:"0x70a08231"+padded})));
    if(responses.length!==valid.length)throw new Error("Multicall result count does not match token registry");
    for(let i=0;i<valid.length;i++){
     const x=valid[i],result=responses[i];
     if(!result.success){failures.push({symbol:x.token.symbol||"Unknown",address:x.address,reason:"Token balanceOf call reverted"});continue;}
     try{const holding=buildHolding(x.token,result.returnData);successfulReads++;if(holding)results.push(holding);}
     catch(e){failures.push({symbol:x.token.symbol||"Unknown",address:x.address,reason:e.message});}
    }
   }catch(e){for(const x of valid)failures.push({symbol:x.token.symbol||"Unknown",address:x.address,reason:e.message});}
  }
  const holdings=results,failedReads=failures.length,scanComplete=registryComplete&&failedReads===0&&successfulReads===tokens.length;
  return res.status(200).json({address,chainId:8453,fetchedAt:new Date().toISOString(),registryCount:tokens.length,registryPages,registryComplete,registryError,scanComplete,scanStats:{tokensDiscovered:tokens.length,successfulReads,failedReads,holdingsFound:holdings.length},failures,holdings,source:"Coinbase Tokenized Stocks API + Base Multicall3 eth_call",valuationNote:"NAV is an issuer/Chainlink reference value, not an executable bid or ask. Values are withheld when the NAV timestamp is missing or older than 24 hours. A scan marked incomplete must not be interpreted as a zero-holdings result."});
 }catch(e){return res.status(502).json({error:"Portfolio scan failed",detail:e.message})}
}