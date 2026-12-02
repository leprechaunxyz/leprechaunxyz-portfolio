export default async function handler(req,res){
  res.setHeader("Access-Control-Allow-Origin","*");
  res.setHeader("Access-Control-Allow-Methods","GET,OPTIONS");
  res.setHeader("Cache-Control","s-maxage=60, stale-while-revalidate=120");
  if(req.method==="OPTIONS")return res.status(204).end();
  if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
  try{
    const requested=[...new Set(String(req.query.addresses||"").split(",").filter(x=>/^0x[a-fA-F0-9]{40}$/.test(x)).map(x=>x.toLowerCase()))].slice(0,30);
    if(!requested.length)return res.status(200).json({pairs:[],fetchedAt:new Date().toISOString(),source:"DexScreener"});
    const r=await fetch("https://api.dexscreener.com/latest/dex/tokens/"+requested.join(","));
    if(!r.ok)throw new Error("DEX market endpoint "+r.status);
    const j=await r.json();
    const wanted=new Set(requested),pairs=[];
    for(const p of j.pairs||[]){
      if(p.chainId!=="base")continue;
      const base=p.baseToken||{},quote=p.quoteToken||{};
      const baseAddress=String(base.address||"").toLowerCase(),quoteAddress=String(quote.address||"").toLowerCase();
      const basePrice=p.priceUsd?Number(p.priceUsd):null;
      const native=p.priceNative?Number(p.priceNative):null;
      const liquidity=p.liquidity?.usd==null?null:Number(p.liquidity.usd);
      const volume=p.volume?.h24==null?null:Number(p.volume.h24);
      const change=p.priceChange?.h24==null?null:Number(p.priceChange.h24);
      const common={pairAddress:p.pairAddress,dexId:p.dexId,url:p.url,liquidityUsd:liquidity,volume24h:volume,fdv:p.fdv??null,observedAt:new Date().toISOString()};
      if(wanted.has(baseAddress)){
        pairs.push({...common,address:baseAddress,symbol:base.symbol,priceUsd:Number.isFinite(basePrice)?basePrice:null,priceChange24h:Number.isFinite(change)?change:null,tokenSide:"base"});
      }
      if(wanted.has(quoteAddress)){
        const quotePrice=Number.isFinite(basePrice)&&Number.isFinite(native)&&native>0?basePrice/native:null;
        pairs.push({...common,address:quoteAddress,symbol:quote.symbol,priceUsd:Number.isFinite(quotePrice)?quotePrice:null,priceChange24h:null,priceChangeBasis:"unavailable_for_quote_side",tokenSide:"quote"});
      }
    }
    return res.status(200).json({fetchedAt:new Date().toISOString(),requestedAddresses:requested,pairs,source:"DexScreener",note:"A pool is matched against both its base and quote token. Quote-side USD prices are derived from the pool's base-token USD price and native pair ratio. Quote-side 24-hour percentage change is withheld because the pair-level change cannot safely establish the quote token's USD change. DEX prices and liquidity are market observations, not issuer NAV or guaranteed execution prices."});
  }catch(e){
    return res.status(502).json({error:"Market data unavailable",detail:e.message});
  }
}