import newsCore from "../lib/news-core.cjs";
const { filingText, extract8KSections, isLikelyCompanyNews, xml, containsExactPhrase } = newsCore;
const companies={
 AAPL:{name:"Apple",cik:"0000320193"},MSFT:{name:"Microsoft",cik:"0000789019"},NVDA:{name:"NVIDIA",cik:"0001045810"},META:{name:"Meta Platforms",cik:"0001326801"},GOOGL:{name:"Alphabet",cik:"0001652044"},AMZN:{name:"Amazon",cik:"0001018724"},TSLA:{name:"Tesla",cik:"0001318605"},MSTR:{name:"Strategy",cik:"0001050446"},COIN:{name:"Coinbase",cik:"0001679788"},CRCL:{name:"Circle",cik:"0001876042"},INTC:{name:"Intel",cik:"0000050863"},ORCL:{name:"Oracle",cik:"0001341439"},SNDK:{name:"SanDisk",cik:"0002023554"},SPCX:{name:"SpaceX",cik:null}
};
const SEC_HEADERS={"User-Agent":"PPC Portfolio Intelligence (github.com/leprechaunxyz/leprechaunxyz-portfolio)","Accept":"text/html,application/json"};

async function getFilingSections(cik,accession,document,form){
 if(form!=="8-K"||!accession||!document)return [];
 try{const url="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replace(/-/g,"")+"/"+document;const r=await fetch(url,{headers:SEC_HEADERS});if(!r.ok)return [];const html=await r.text();return extract8KSections(filingText(html)).map(x=>({...x,sourceUrl:url}));}catch(e){return []}
}
export default async function handler(req,res){
 res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Access-Control-Allow-Methods","GET,OPTIONS");res.setHeader("Cache-Control","s-maxage=900, stale-while-revalidate=1800");
 if(req.method==="OPTIONS")return res.status(204).end();if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
 const diagnostics={newsFetches:0,newsResponses:0,newsFailures:0,newsCandidates:0,newsFiltered:0,secFetches:0,secResponses:0,secFailures:0,filingDocumentsFetched:0};
 const rawQuery=String(req.query.q||"").trim();
 if(rawQuery){
  const query=rawQuery.slice(0,120);
  try{
   const url="https://news.google.com/rss/search?q="+encodeURIComponent('"'+query+'"')+"&hl=en-US&gl=US&ceid=US:en";
   const response=await fetch(url,{headers:{"User-Agent":"PPC Portfolio Intelligence/1.0"}});
   if(!response.ok)return res.status(502).json({error:"Search provider unavailable",detail:"Google News returned HTTP "+response.status,items:[],filings:[]});
   const feed=await response.text(),chunks=feed.match(/<item>[\s\S]*?<\/item>/gi)||[],items=[];
   for(const item of chunks.slice(0,40)){
    const title=xml(item,"title"),description=xml(item,"description"),link=xml(item,"link"),published=xml(item,"pubDate"),source=xml(item,"source");
    const searchable=title+" "+description;
    if(!title||!link||!containsExactPhrase(searchable,query))continue;
    items.push({title,url:link,description,publishedAt:published&&!Number.isNaN(Date.parse(published))?new Date(published).toISOString():null,source:source||"Google News discovery",kind:"news",searchQuery:query,exactMatch:true,matchLocation:containsExactPhrase(title,query)?"headline":"description",verification:"Exact phrase found in the returned headline or source description. This is a discovery lead, not verification of the underlying claim."});
    if(items.length>=12)break;
   }
   return res.status(200).json({fetchedAt:new Date().toISOString(),searchQuery:query,exactMatchRequired:true,items,filings:[],diagnostics:{provider:"Google News RSS",candidates:chunks.length,exactMatches:items.length},note:"Only sources whose headline or RSS description contains the exact normalized search phrase are returned. Results are discovery leads; the source page must still be reviewed."});
  }catch(e){return res.status(502).json({error:"Search unavailable",detail:e.message,items:[],filings:[]});}
 }

 const symbols=String(req.query.symbols||"").split(",").map(x=>x.replace(/c$/i,"").toUpperCase()).filter(x=>/^[A-Z0-9.]{1,12}$/.test(x)).slice(0,8);if(!symbols.length)return res.status(200).json({items:[],filings:[],fetchedAt:new Date().toISOString()});
 try{
  const groups=await Promise.all(symbols.map(async(sym)=>{
   const c=companies[sym]||{name:sym,cik:null},items=[],filings=[];
   const queries=[
    {query:'"'+c.name+'" stock',angle:"general coverage"},
    {query:'"'+c.name+'" (lawsuit OR investigation OR recall OR breach OR delay OR regulatory OR downgrade OR impairment OR loss)',angle:"potential downside context"},
    {query:'"'+c.name+'" (guidance OR contract OR launch OR approval OR growth OR expansion OR results)',angle:"potential upside or operating context"}
   ];
   const seenNews=new Set();
   for(const search of queries){try{diagnostics.newsFetches++;const q=encodeURIComponent(search.query),u="https://news.google.com/rss/search?q="+q+"&hl=en-US&gl=US&ceid=US:en",r=await fetch(u,{headers:{"User-Agent":"PPC Portfolio Intelligence/1.0"}});if(!r.ok){diagnostics.newsFailures++;continue;}diagnostics.newsResponses++;const t=await r.text(),chunks=t.match(/<item>[\s\S]*?<\/item>/gi)||[];for(const x of chunks.slice(0,3)){const title=xml(x,"title"),link=xml(x,"link"),pub=xml(x,"pubDate"),source=xml(x,"source");if(title&&link){diagnostics.newsCandidates++;if(!isLikelyCompanyNews(title,sym,c.name)){diagnostics.newsFiltered++;continue;}if(seenNews.has(link))continue;seenNews.add(link);items.push({symbol:sym,company:c.name,title,url:link,publishedAt:pub&&!Number.isNaN(Date.parse(pub))?new Date(pub).toISOString():null,source:source||"Google News discovery",kind:"news",searchAngle:search.angle,evidenceRole:"unassessed",verification:"Discovery lead only — query category is not evidence that this item supports or contradicts a thesis"});}}}catch(e){diagnostics.newsFailures++;}}
   if(c.cik){try{diagnostics.secFetches++;const r=await fetch("https://data.sec.gov/submissions/CIK"+c.cik+".json",{headers:{...SEC_HEADERS,"Accept":"application/json"}});if(r.ok){diagnostics.secResponses++;const j=await r.json(),rec=j.filings?.recent||{};for(let i=0;i<(rec.form||[]).length&&filings.length<4;i++){const form=rec.form[i];if(["8-K","10-Q","10-K","6-K","20-F"].includes(form)){const accession=rec.accessionNumber[i],document=rec.primaryDocument[i],url="https://www.sec.gov/Archives/edgar/data/"+Number(c.cik)+"/"+accession.replace(/-/g,"")+"/"+document;const filing={symbol:sym,company:c.name,title:c.name+" — "+form+" filing",form,filedAt:rec.filingDate[i],url,accession,source:"U.S. SEC EDGAR",kind:"filing",verification:"Primary regulatory filing",sections:[]};if(form==="8-K"&&filings.filter(x=>x.form==="8-K").length<2)filing.sections=await getFilingSections(c.cik,accession,document,form);filings.push(filing);diagnostics.filingDocumentsFetched++;}}}else diagnostics.secFailures++;}catch(e){diagnostics.secFailures++;}}
   return {items,filings};
  }));
  const items=groups.flatMap(x=>x.items).sort((a,b)=>new Date(b.publishedAt||0)-new Date(a.publishedAt||0)),filings=groups.flatMap(x=>x.filings).sort((a,b)=>new Date(b.filedAt)-new Date(a.filedAt));
  return res.status(200).json({fetchedAt:new Date().toISOString(),items,filings,diagnostics,note:"News results are discovery leads, not verified facts. SEC EDGAR filing metadata is primary-source evidence. Extracted 8-K sections are direct text excerpts with source links; extraction does not establish materiality, causality or price direction."});
 }catch(e){return res.status(502).json({error:"Research feeds unavailable",detail:e.message})}
}