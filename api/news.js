import newsCore from "../lib/news-core.cjs";

const { filingText, extract8KSections, isLikelyCompanyNews, xml, containsExactPhrase } = newsCore;
const companies = {
  AAPL: { name: "Apple", cik: "0000320193" },
  MSFT: { name: "Microsoft", cik: "0000789019" },
  NVDA: { name: "NVIDIA", cik: "0001045810" },
  META: { name: "Meta Platforms", cik: "0001326801" },
  GOOGL: { name: "Alphabet", cik: "0001652044" },
  AMZN: { name: "Amazon", cik: "0001018724" },
  TSLA: { name: "Tesla", cik: "0001318605" },
  MSTR: { name: "Strategy", cik: "0001050446" },
  COIN: { name: "Coinbase", cik: "0001679788" },
  CRCL: { name: "Circle", cik: "0001876042" },
  INTC: { name: "Intel", cik: "0000050863" },
  ORCL: { name: "Oracle", cik: "0001341439" },
  SNDK: { name: "SanDisk", cik: "0002023554" },
  SPCX: { name: "SpaceX", cik: null }
};
const NEWS_HEADERS = { "User-Agent": "PPC Portfolio Intelligence/1.0", "Accept": "application/rss+xml, application/xml, text/xml" };
const SEC_USER_AGENT = String(process.env.SEC_USER_AGENT || "").trim();
const SEC_HEADERS = { "User-Agent": SEC_USER_AGENT, "Accept": "application/json, text/html" };
const NEWS_ANGLES = [
  { suffix: "stock", angle: "general coverage" },
  { suffix: "(lawsuit OR investigation OR recall OR breach OR delay OR regulatory OR downgrade OR impairment OR loss)", angle: "potential downside context" },
  { suffix: "(guidance OR contract OR launch OR approval OR growth OR expansion OR results)", angle: "potential upside or operating context" },
  { suffix: "(response OR denies OR denial OR correction OR dismissed OR settlement OR revised OR rebuttal)", angle: "response or counter-evidence search" }
];

function screenEvent(text, sourceKind = "news") {
  const value = String(text || "");
  const rules = [
    { type: "Regulatory or legal", key: "regulatory_legal", patterns: [/\b(lawsuit|litigation|antitrust|antitrust|regulator|regulatory|probe|investigation|subpoena|settlement|fine|sanction|court|appeal|compliance|consent decree)\b/i], questions: ["What authority, court or counterparty is involved?", "Is this an allegation, investigation, ruling or final resolution?", "What is the stated financial or operating consequence?"], watch: ["Official regulator or court updates", "Company response and any appeal", "Final remedy, settlement or dismissal"] },
    { type: "Cybersecurity or data incident", key: "cybersecurity", patterns: [/\b(cyber|ransomware|hack(?:ed|ing)?|data breach|security breach|data leak|unauthorized access|outage)\b/i], questions: ["What systems, customers or data are affected?", "Is the incident contained and independently confirmed?", "Are costs, legal exposure or service disruption disclosed?"], watch: ["Company incident updates", "Regulatory notifications or customer impact", "Service restoration and disclosed costs"] },
    { type: "Financial results", key: "financial_results", patterns: [/\b(earnings|quarterly results|annual results|revenue|profit|loss|margin|cash flow|results of operations|financial results)\b/i], questions: ["Which reporting period and metric changed?", "How does the result compare with prior guidance and the same period last year?", "Are figures GAAP, non-GAAP, preliminary or audited?"], watch: ["Full earnings release and filing", "Guidance reconciliation", "Cash flow, margins and segment detail"] },
    { type: "Guidance or outlook", key: "guidance_outlook", patterns: [/\b(guidance|forecast|outlook|raises? (?:its )?forecast|cuts? (?:its )?forecast|expects? .* revenue|revises? .* outlook)\b/i], questions: ["Was guidance raised, lowered, withdrawn or reaffirmed?", "Which period and assumptions does it cover?", "What changed versus the previous outlook?"], watch: ["Updated guidance in the original release", "Management explanation and assumptions", "Subsequent revisions or results"] },
    { type: "Capital, debt or liquidity", key: "capital_liquidity", patterns: [/\b(debt|bond|credit facility|loan|liquidity|refinanc|default|covenant|offering|share sale|buyback|repurchase|dividend|bankruptcy|going concern|impairment|write[- ]?down)\b/i], questions: ["What amount, maturity or asset is involved?", "Does this change leverage, liquidity, dilution or covenants?", "Is the charge cash, non-cash, recurring or one-off?"], watch: ["Full terms and maturity schedule", "Cash and covenant disclosures", "Subsequent financing or impairment updates"] },
    { type: "Leadership or governance", key: "leadership_governance", patterns: [/\b(ceo|chief executive|cfo|chief financial officer|chairman|chairwoman|director|board|resign(?:s|ed|ation)?|appointed|succession|executive departure)\b/i], questions: ["Which role changed and when does it take effect?", "Was a reason disclosed?", "Is an interim or permanent successor named?"], watch: ["Official appointment or departure filing", "Succession plan", "Related governance or compensation disclosures"] },
    { type: "Product or operations", key: "product_operations", patterns: [/\b(product|launch|recall|production|factory|manufactur|shipment|supply chain|capacity|service|customer|contract|orders?|delivery|approval|clinical trial)\b/i], questions: ["Is the development announced, shipped, approved or only planned?", "Which products, geographies or customers are affected?", "Is there a quantified revenue, cost or timing impact?"], watch: ["Operational milestones", "Regulatory or customer confirmation", "Delivery, production or adoption data"] },
    { type: "Corporate transaction", key: "corporate_transaction", patterns: [/\b(acquisition|acquires|merger|merges|takeover|divest|spin[- ]?off|joint venture|strategic investment|asset sale)\b/i], questions: ["Is the transaction proposed, signed, approved or completed?", "What are the consideration, conditions and closing timeline?", "What approvals or financing remain outstanding?"], watch: ["Definitive agreement and conditions", "Regulatory/shareholder approvals", "Closing or termination announcement"] }
  ];
  const matches = rules.filter(rule => rule.patterns.some(pattern => pattern.test(value)));
  const chosen = matches[0] || { type: "General company development", key: "general", questions: ["What exactly changed, and what is confirmed by the original source?", "Does the development affect operations, financials or strategy?", "What follow-up disclosure would establish its significance?"], watch: ["Original company announcement or filing", "Follow-up disclosures", "Independent reporting"] };
  const reviewPriority = ["Regulatory or legal", "Cybersecurity or data incident", "Capital, debt or liquidity"].includes(chosen.type) ? "Elevated review focus" : "Standard review";
  return {
    eventType: chosen.type, eventKey: chosen.key, matchedRules: matches.map(rule => rule.key),
    reviewPriority, priorityBasis: "Deterministic headline/filing-text screening; not a risk rating or prediction",
    sourceClass: sourceKind === "filing" ? "Primary regulatory record" : "Secondary discovery lead",
    exposurePathway: ({
      regulatory_legal: "Regulatory access, legal costs, remedies or operating constraints",
      cybersecurity: "Service continuity, incident response costs, customer trust or regulatory exposure",
      financial_results: "Revenue, margins, cash generation and reported financial condition",
      guidance_outlook: "Management expectations, operating assumptions and forward outlook",
      capital_liquidity: "Funding access, leverage, refinancing, dilution or balance-sheet flexibility",
      leadership_governance: "Management continuity, execution oversight and governance",
      product_operations: "Product adoption, delivery, capacity, supply chain and operating costs",
      corporate_transaction: "Transaction terms, financing, approvals, integration and closing conditions",
      general: "Issuer strategy, operations and financial disclosures"
    })[chosen.key],
    reviewQuestions: chosen.questions, watchFor: chosen.watch,
    direction: "not_assessed", materiality: "not_assessed",
    holdingImpact: "not_assessed", corroboration: "not_assessed",
    limitations: "This is an issuer-level pathway for reviewing a company held through a supported token. It does not establish causation, materiality, share ownership rights, event direction or price impact."
  };
}

const now = () => new Date().toISOString();
const parsedDate = value => value && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : null;

async function fetchText(url, headers, timeout = 9000) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(timeout) });
  if (!response.ok) throw new Error("Upstream returned HTTP " + response.status);
  return response.text();
}

async function searchNews(company, symbol, angle) {
  const query = '"' + company + '" ' + angle.suffix;
  const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=en-US&gl=US&ceid=US:en";
  const feed = await fetchText(url, NEWS_HEADERS);
  const chunks = feed.match(/<item>[\s\S]*?<\/item>/gi) || [];
  const items = [];
  for (const chunk of chunks.slice(0, 12)) {
    const title = xml(chunk, "title");
    const description = xml(chunk, "description");
    const link = xml(chunk, "link");
    const published = xml(chunk, "pubDate");
    const source = xml(chunk, "source");
    if (!title || !link || !isLikelyCompanyNews(title, symbol, company)) continue;
    items.push({
      symbol, company, title, description, url: link,
      publishedAt: parsedDate(published), source: source || "Google News discovery",
      kind: "news", searchAngle: angle.angle, searchAngles: [angle.angle], evidenceRole: "unassessed", assessment: screenEvent(title + " " + description, "news"),
      verification: "Discovery lead only. The source page must be reviewed before treating the headline as evidence."
    });
    if (items.length >= 4) break;
  }
  return { items, candidates: chunks.length };
}

async function getFilingSections(cik, accession, document, form) {
  if (form !== "8-K" || !accession || !document) return [];
  const url = "https://www.sec.gov/Archives/edgar/data/" + Number(cik) + "/" + accession.replace(/-/g, "") + "/" + document;
  try {
    const html = await fetchText(url, SEC_HEADERS, 7000);
    return extract8KSections(filingText(html)).map(section => ({ ...section, assessment: screenEvent(section.heading + " " + section.excerpt, "filing"), sourceUrl: url }));
  } catch {
    return [];
  }
}

async function getCompanyFilings(symbol, company, cik) {
  if (!cik) return { filings: [], secFailure: false };
  if (!SEC_USER_AGENT || !/\S+\s+[^\s@]+@[^\s@]+\.[^\s@]+/.test(SEC_USER_AGENT)) {
    return { filings: [], secFailure: true, secError: "Configure SEC_USER_AGENT in Vercel as: PPC Portfolio Clarity contact@your-domain.com" };
  }
  const url = "https://data.sec.gov/submissions/CIK" + cik + ".json";
  try {
    const raw = await fetchText(url, SEC_HEADERS, 9000);
    const data = JSON.parse(raw);
    const recent = data.filings?.recent || {};
    const filings = [];
    for (let i = 0; i < (recent.form || []).length && filings.length < 4; i++) {
      const form = recent.form[i];
      if (!["8-K", "10-Q", "10-K", "6-K", "20-F"].includes(form)) continue;
      const accession = recent.accessionNumber?.[i];
      const document = recent.primaryDocument?.[i];
      if (!accession || !document) continue;
      const filingUrl = "https://www.sec.gov/Archives/edgar/data/" + Number(cik) + "/" + accession.replace(/-/g, "") + "/" + document;
      const filing = {
        symbol, company, title: company + " — " + form + " filing",
        form, filedAt: recent.filingDate?.[i] || null, url: filingUrl,
        accession, source: "U.S. SEC EDGAR", kind: "filing",
        verification: "Primary regulatory filing", assessment: screenEvent(form + " " + company, "filing"), sections: []
      };
      if (form === "8-K" && filings.filter(item => item.form === "8-K").length < 2) {
        filing.sections = await getFilingSections(cik, accession, document, form);
        filing.assessment = filing.sections[0]?.assessment || screenEvent(company + " " + form, "filing");
      }
      filings.push(filing);
    }
    return { filings, secFailure: false };
  } catch (error) {
    return { filings: [], secFailure: true, secError: error?.message || "SEC submissions request failed" };
  }
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS");
  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const rawQuery = String(req.query.q || "").trim();
  if (rawQuery) {
    const query = rawQuery.slice(0, 120);
    try {
      const url = "https://news.google.com/rss/search?q=" + encodeURIComponent('"' + query + '"') + "&hl=en-US&gl=US&ceid=US:en";
      const feed = await fetchText(url, NEWS_HEADERS);
      const chunks = feed.match(/<item>[\s\S]*?<\/item>/gi) || [];
      const items = [];
      for (const chunk of chunks.slice(0, 40)) {
        const title = xml(chunk, "title");
        const description = xml(chunk, "description");
        const link = xml(chunk, "link");
        const published = xml(chunk, "pubDate");
        const source = xml(chunk, "source");
        if (!title || !link || !containsExactPhrase(title + " " + description, query)) continue;
        items.push({
          title, url: link, description, publishedAt: parsedDate(published),
          source: source || "Google News discovery", kind: "news",
          searchQuery: query, exactMatch: true,
          matchLocation: containsExactPhrase(title, query) ? "headline" : "description",
          verification: "Exact phrase found in the returned headline or source description. This is a discovery lead, not verification of the underlying claim.", assessment: screenEvent(title + " " + description, "news")
        });
        if (items.length >= 12) break;
      }
      return res.status(200).json({
        fetchedAt: now(), searchQuery: query, exactMatchRequired: true, items, filings: [],
        diagnostics: { provider: "Google News RSS", candidates: chunks.length, exactMatches: items.length },
        note: "Only results containing the complete normalized search phrase in the headline or RSS description are returned. Review the original source."
      });
    } catch (error) {
      return res.status(502).json({ error: "Search provider unavailable", detail: error.message, items: [], filings: [] });
    }
  }

  const symbols = [...new Set(String(req.query.symbols || "").split(",")
    .map(value => value.replace(/c$/i, "").toUpperCase())
    .filter(value => /^[A-Z0-9.]{1,12}$/.test(value)))].slice(0, 8);
  if (!symbols.length) return res.status(200).json({ fetchedAt: now(), items: [], filings: [], diagnostics: { symbolsRequested: 0 } });

  const diagnostics = {
    symbolsRequested: symbols.length, newsRequests: 0, newsResponses: 0,
    newsFailures: 0, newsCandidates: 0, newsAccepted: 0,
    secRequests: 0, secResponses: 0, secFailures: 0, secErrors: [], filingDocumentsFetched: 0
  };

  try {
    const results = await Promise.all(symbols.map(async symbol => {
      const company = companies[symbol] || { name: symbol, cik: null };
      const newsTasks = NEWS_ANGLES.map(angle => searchNews(company.name, symbol, angle));
      const [newsResults, filingResult] = await Promise.all([
        Promise.allSettled(newsTasks),
        (async () => {
          if (!company.cik) return { filings: [], secFailure: false };
          return getCompanyFilings(symbol, company.name, company.cik);
        })()
      ]);

      const items = [];
      for (const result of newsResults) {
        diagnostics.newsRequests++;
        if (result.status === "rejected") { diagnostics.newsFailures++; continue; }
        diagnostics.newsResponses++;
        diagnostics.newsCandidates += result.value.candidates;
        items.push(...result.value.items);
      }
      const uniqueMap = new Map();
      for (const item of items) {
        const prior = uniqueMap.get(item.url);
        if (!prior) uniqueMap.set(item.url, item);
        else prior.searchAngles = [...new Set([...(prior.searchAngles || [prior.searchAngle]), item.searchAngle].filter(Boolean))];
      }
      const uniqueItems = [...uniqueMap.values()];
      diagnostics.newsAccepted += uniqueItems.length;
      diagnostics.secRequests += company.cik ? 1 : 0;
      if (filingResult.secFailure) { diagnostics.secFailures++; diagnostics.secErrors.push({ symbol, error: filingResult.secError }); }
      else if (company.cik) diagnostics.secResponses++;
      diagnostics.filingDocumentsFetched += filingResult.filings.length;
      return { items: uniqueItems, filings: filingResult.filings };
    }));

    const items = results.flatMap(result => result.items)
      .sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0));
    const filings = results.flatMap(result => result.filings)
      .sort((a, b) => new Date(b.filedAt || 0) - new Date(a.filedAt || 0));
    return res.status(200).json({
      fetchedAt: now(), items, filings, diagnostics,
      note: "News is a discovery lead, not a verified fact. SEC EDGAR filing metadata is primary-source evidence. Extracted 8-K sections are direct text excerpts; extraction does not establish materiality, causality or price direction."
    });
  } catch (error) {
    return res.status(502).json({
      error: "Research feeds unavailable", detail: error.message,
      fetchedAt: now(), items: [], filings: [], diagnostics
    });
  }
}
