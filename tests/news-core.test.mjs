import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { filingText, classifySection, extract8KSections, isLikelyCompanyNews, xml } = require("../lib/news-core.cjs");
test("converts filing HTML into readable text and decodes common entities",()=>{const t=filingText("<p>Revenue &amp; income</p><div>Costs&nbsp;rose</div>");assert.match(t,/Revenue & income/);assert.match(t,/Costs rose/);});
test("selects substantive 8-K section over shorter table-of-contents occurrence",()=>{const src="Item 2.02 Results of Operations. Item 5.02 Leadership. "+"Item 2.02 Results of Operations and Financial Condition. "+("The company reported revenue, operating income, cash flow and updated guidance. ").repeat(5)+"Item 5.02 Departure of Directors. "+("The company announced the appointment of a new chief executive officer effective immediately. ").repeat(4);const out=extract8KSections(src);const a=out.find(x=>x.item==="2.02"),b=out.find(x=>x.item==="5.02");assert.ok(a?.excerpt.includes("updated guidance"));assert.ok(b?.excerpt.includes("chief executive officer"));});
test("classifies filing items without inferring direction or materiality",()=>{const c=classifySection("2.06");assert.equal(c.category,"Impairment");assert.equal(c.direction,"not_assessed");assert.equal(c.materiality,"not_assessed");});
test("unknown item remains unclassified",()=>{const c=classifySection("4.01");assert.equal(c.classificationMethod,"none");assert.equal(c.direction,"not_assessed");});
test("does not invent sections when text contains no supported item headings",()=>{assert.deepEqual(extract8KSections("A company filed an annual report with exhibits."),[]);});
test("caps extracted sections and excerpt size",()=>{const codes=["1.01","1.02","2.02","2.03","2.05","2.06","5.02","7.01","8.01","9.01"];const src=codes.map(c=>"Item "+c+" Heading. "+("Substantive disclosure text describing the reported event and relevant details. ").repeat(30)).join(" ");const out=extract8KSections(src);assert.ok(out.length<=6);assert.ok(out.every(x=>x.excerpt.length<=1801));});

test("filters unrelated Apple River stories from Apple issuer research",()=>{assert.equal(isLikelyCompanyNews("Raids in Burlington County linked to Apple River investigation","AAPL","Apple"),false);});
test("keeps Apple issuer headlines with product or market context",()=>{assert.equal(isLikelyCompanyNews("Is Apple the safe haven in this AI sell-off?","AAPL","Apple"),true);assert.equal(isLikelyCompanyNews("Apple announces new iPhone features","AAPL","Apple"),true);});
test("filters company-name matches without relevant market or operating context",()=>{assert.equal(isLikelyCompanyNews("Meta character in a new TV series","META","Meta Platforms"),false);assert.equal(isLikelyCompanyNews("Meta revenue grows as ad business expands","META","Meta Platforms"),true);});

test("parses RSS XML fields and decodes entities and CDATA",()=>{const item="<title><![CDATA[Apple &amp; AI update]]></title>";assert.equal(xml(item,"title"),"Apple & AI update");});
