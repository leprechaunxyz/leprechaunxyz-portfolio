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
  { suffix: "(guidance OR contract OR launch OR approval OR growth OR expansion OR results)", angle: "potential upside or operating context" }
];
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
      kind: "news", searchAngle: angle.angle, evidenceRole: "unassessed",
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
    return extract8KSections(filingText(html)).map(section => ({ ...section, sourceUrl: url }));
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
        verification: "Primary regulatory filing", sections: []
      };
      if (form === "8-K" && filings.filter(item => item.form === "8-K").length < 2) {
        filing.sections = await getFilingSections(cik, accession, document, form);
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
          verification: "Exact phrase found in the returned headline or source description. This is a discovery lead, not verification of the underlying claim."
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
      const uniqueItems = [...new Map(items.map(item => [item.url, item])).values()];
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
