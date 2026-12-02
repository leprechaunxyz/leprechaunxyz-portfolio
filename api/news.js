const companies={
 AAPL:{name:"Apple",cik:"0000320193"},MSFT:{name:"Microsoft",cik:"0000789019"},NVDA:{name:"NVIDIA",cik:"0001045810"},META:{name:"Meta Platforms",cik:"0001326801"},GOOGL:{name:"Alphabet",cik:"0001652044"},AMZN:{name:"Amazon",cik:"0001018724"},TSLA:{name:"Tesla",cik:"0001318605"},MSTR:{name:"Strategy",cik:"0001050446"},COIN:{name:"Coinbase",cik:"0001679788"},CRCL:{name:"Circle",cik:"0001876042"},INTC:{name:"Intel",cik:"0000050863"},ORCL:{name:"Oracle",cik:"0001341439"},SNDK:{name:"SanDisk",cik:"0002023554"},SPCX:{name:"SpaceX",cik:null}
};
const SEC_HEADERS={"User-Agent":"PPC Portfolio Intelligence (github.com/leprechaunxyz/leprechaunxyz-portfolio)","Accept":"text/html,application/json"};
function xml(s,tag){const m=s.match(new RegExp("<"+tag+"[^>]*>([\\s\\S]*?)</"+tag+">","i"));return m?m[1].replace(/<!\[CDATA\[|\]\]>/g,"").replace(/<[^>]+>/g,"").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").trim():"";}
function decode(s){return s.replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n))).replace(/&#x([a-f\d]+);/gi,(_,n)=>String.fromCharCode(parseInt(n,16)));}
function filingText(html){return decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi," ").replace(/<\/(p|div|tr|h[1-6]|li|br|table)>/gi,"\n").replace(/<[^>]+>/g," ").replace(/[\t\f\r ]+/g," ").replace(/\n[ \t]+/g,"\n")).replace(/\n{3,}/g,"\n\n").trim();}
function classifySection(item){
 const map={
 "1.01":{category:"Material agreement",description:"A material definitive agreement is reported. Review counterparties, obligations, conditions and termination clauses.",review:["Counterparty identity","Consideration and obligations","Conditions precedent","Termination rights"]},
 "1.02":{category:"Agreement termination",description:"A material definitive agreement termination is reported. Determine whether termination is expected, disputed or completed.",review:["Reason for termination","Effective date","Financial consequences","Replacement arrangements"]},
 "2.02":{category:"Financial results or update",description:"Results of operations or financial condition are reported. Compare the filing with prior guidance and reported periods.",review:["Revenue and profitability","Guidance changes","Cash flow and liquidity","Non-GAAP reconciliation"]},
 "2.03":{category:"Financial obligation",description:"A direct financial obligation is reported. Review size, maturity, covenants and recourse.",review:["Principal and interest","Maturity","Covenants","Collateral and recourse"]},
 "2.05":{category:"Restructuring or exit costs",description:"Exit or disposal costs are reported. Review expected charges, cash costs and execution timeline.",review:["Expected total costs","Cash versus non-cash charges","Affected operations","Execution timeline"]},
 "2.06":{category:"Impairment",description:"A material impairment charge is reported. Review affected assets, assumptions and cash-flow implications.",review:["Asset or business affected","Charge amount","Underlying assumptions","Cash-flow implications"]},
 "5.02":{category:"Leadership or governance change",description:"A director or certain officer departure, election or appointment is reported. Review role, timing and stated reason.",review:["Role and responsibilities","Effective date","Stated reason","Succession and interim coverage"]},
 "7.01":{category:"Regulation FD disclosure",description:"Information is furnished under Regulation FD. The item heading alone does not establish whether the information is material.",review:["Exhibit contents","Whether information is furnished or filed","Related issuer announcement"]},
 "8.01":{category:"Other event",description:"An other event is reported. The section requires direct reading; the item number does not indicate direction or materiality.",review:["Specific event described","Effective date","Financial or operational consequences"]},
 "9.01":{category:"Exhibits or financial statements",description:"Exhibits or financial statements are listed. Review the linked exhibits for substantive evidence.",review:["Exhibit index","Material agreements","Press releases","Financial statements"]}
 };
 const v=map[item];return v?{...v,classificationMethod:"SEC item-number taxonomy",direction:"not_assessed",materiality:"not_assessed"}:{category:"Unclassified filing section",description:"Read the original source; no classification rule matched.",review:[],classificationMethod:"none",direction:"not_assessed",materiality:"not_assessed"};
}
function extract8KSections(text){
 const labels={"1.01":"Entry into a Material Definitive Agreement","1.02":"Termination of a Material Definitive Agreement","2.02":"Results of Operations and Financial Condition","2.03":"Creation of a Direct Financial Obligation","2.05":"Costs Associated with Exit or Disposal Activities","2.06":"Material Impairments","5.02":"Departure or Election of Directors or Certain Officers","7.01":"Regulation FD Disclosure","8.01":"Other Events","9.01":"Financial Statements and Exhibits"};
 const matches=[...text.matchAll(/\bItem\s+(1\.01|1\.02|2\.02|2\.03|2\.05|2\.06|5\.02|7\.01|8\.01|9\.01)\b/gi)],out=[],seen=new Set();
 for(let i=0;i<matches.length;i++){const m=matches[i],code=m[1];if(seen.has(code))continue;seen.add(code);const start=m.index,end=matches[i+1]?.index??Math.min(text.length,start+9000);let excerpt=text.slice(start,end).replace(/\s+/g," ").trim();if(excerpt.length>1800)excerpt=excerpt.slice(0,1800).trim()+"…";if(excerpt.length>100)out.push({item:code,heading:labels[code],excerpt,...classifySection(code),extraction:"SEC filing text excerpt; automated section-boundary extraction, not an interpretation"});}
 return out.slice(0,6);
}
async function getFilingSections(cik,accession,document,form){
 if(form!=="8-K"||!accession||!document)return [];
 try{const url="https://www.sec.gov/Archives/edgar/data/"+Number(cik)+"/"+accession.replace(/-/g,"")+"/"+document;const r=await fetch(url,{headers:SEC_HEADERS});if(!r.ok)return [];const html=await r.text();return extract8KSections(filingText(html)).map(x=>({...x,sourceUrl:url}));}catch(e){return []}
}
export default async function handler(req,res){
 res.setHeader("Access-Control-Allow-Origin","*");res.setHeader("Access-Control-Allow-Methods","GET,OPTIONS");res.setHeader("Cache-Control","s-maxage=900, stale-while-revalidate=1800");
 if(req.method==="OPTIONS")return res.status(204).end();if(req.method!=="GET")return res.status(405).json({error:"Method not allowed"});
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
   for(const search of queries){try{const q=encodeURIComponent(search.query),u="https://news.google.com/rss/search?q="+q+"&hl=en-US&gl=US&ceid=US:en",r=await fetch(u,{headers:{"User-Agent":"PPC Portfolio Intelligence/1.0"}});if(!r.ok)continue;const t=await r.text(),chunks=t.match(/<item>[\s\S]*?<\/item>/gi)||[];for(const x of chunks.slice(0,3)){const title=xml(x,"title"),link=xml(x,"link"),pub=xml(x,"pubDate"),source=xml(x,"source");if(title&&link&&!seenNews.has(link)){seenNews.add(link);items.push({symbol:sym,company:c.name,title,url:link,publishedAt:pub&&!Number.isNaN(Date.parse(pub))?new Date(pub).toISOString():null,source:source||"Google News discovery",kind:"news",searchAngle:search.angle,evidenceRole:"unassessed",verification:"Discovery lead only — query category is not evidence that this item supports or contradicts a thesis"});}}}catch(e){}}
   if(c.cik){try{const r=await fetch("https://data.sec.gov/submissions/CIK"+c.cik+".json",{headers:{...SEC_HEADERS,"Accept":"application/json"}});if(r.ok){const j=await r.json(),rec=j.filings?.recent||{};for(let i=0;i<(rec.form||[]).length&&filings.length<4;i++){const form=rec.form[i];if(["8-K","10-Q","10-K","6-K","20-F"].includes(form)){const accession=rec.accessionNumber[i],document=rec.primaryDocument[i],url="https://www.sec.gov/Archives/edgar/data/"+Number(c.cik)+"/"+accession.replace(/-/g,"")+"/"+document;const filing={symbol:sym,company:c.name,title:c.name+" — "+form+" filing",form,filedAt:rec.filingDate[i],url,accession,source:"U.S. SEC EDGAR",kind:"filing",verification:"Primary regulatory filing",sections:[]};if(form==="8-K"&&filings.filter(x=>x.form==="8-K").length<2)filing.sections=await getFilingSections(c.cik,accession,document,form);filings.push(filing);}}}}catch(e){}}
   return {items,filings};
  }));
  const items=groups.flatMap(x=>x.items).sort((a,b)=>new Date(b.publishedAt||0)-new Date(a.publishedAt||0)),filings=groups.flatMap(x=>x.filings).sort((a,b)=>new Date(b.filedAt)-new Date(a.filedAt));
  return res.status(200).json({fetchedAt:new Date().toISOString(),items,filings,note:"News results are discovery leads, not verified facts. SEC EDGAR filing metadata is primary-source evidence. Extracted 8-K sections are direct text excerpts with source links; extraction does not establish materiality, causality or price direction."});
 }catch(e){return res.status(502).json({error:"Research feeds unavailable",detail:e.message})}
}