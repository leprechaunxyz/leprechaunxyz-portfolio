function decode(s){return s.replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(Number(n))).replace(/&#x([a-f\d]+);/gi,(_,n)=>String.fromCharCode(parseInt(n,16)));}
export function filingText(html){return decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi," ").replace(/<\/(p|div|tr|h[1-6]|li|br|table)>/gi,"\n").replace(/<[^>]+>/g," ").replace(/[\t\f\r ]+/g," ").replace(/\n[ \t]+/g,"\n")).replace(/\n{3,}/g,"\n\n").trim();}
export function classifySection(item){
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
export function extract8KSections(text){
 const labels={"1.01":"Entry into a Material Definitive Agreement","1.02":"Termination of a Material Definitive Agreement","2.02":"Results of Operations and Financial Condition","2.03":"Creation of a Direct Financial Obligation","2.05":"Costs Associated with Exit or Disposal Activities","2.06":"Material Impairments","5.02":"Departure or Election of Directors or Certain Officers","7.01":"Regulation FD Disclosure","8.01":"Other Events","9.01":"Financial Statements and Exhibits"};
 const matches=[...text.matchAll(/\bItem\s+(1\.01|1\.02|2\.02|2\.03|2\.05|2\.06|5\.02|7\.01|8\.01|9\.01)\b/gi)],chosen=new Map();
 for(let i=0;i<matches.length;i++){
  const m=matches[i],code=m[1],start=m.index,end=matches[i+1]?.index??Math.min(text.length,start+9000);
  let excerpt=text.slice(start,end).replace(/\s+/g," ").trim();
  if(excerpt.length>1800)excerpt=excerpt.slice(0,1800).trim()+"…";
  if(excerpt.length<=100)continue;
  const current=chosen.get(code);
  if(!current||excerpt.length>current.excerpt.length)chosen.set(code,{item:code,heading:labels[code],excerpt,...classifySection(code),extraction:"SEC filing text excerpt; automated section-boundary extraction, not an interpretation",_position:start});
 }
 return [...chosen.values()].sort((a,b)=>a._position-b._position).slice(0,6).map(({_position,...item})=>item);
}
