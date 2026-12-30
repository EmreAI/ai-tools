# Open sources

High-quality sources the agent can reach without a login. Search with `site:` filters where a domain is given. Fetch the page or PDF before using a figure.

## Reliability tiers

| Tier | Examples | Use |
|---|---|---|
| 1 | Official statistics, regulators, audited annual reports, filings, peer-reviewed papers | Cite directly |
| 2 | Investor presentations, central bank and international organisation research, established working paper series, top business press | Cite, cross-check numbers that carry the argument |
| 3 | Consulting firm reports, industry associations, trade press | Cite with the publisher named, treat forecasts as their view |
| 4 | Market research press releases, Statista, Wikipedia, blogs, SEO pages | Signpost only, find the original |

## Tracing a number to its primary source

Most numbers found online are copies. Before citing, try these in order, at most two searches.

1. The article names its source. Search for that document directly ("[organisation] [report title] [year]").
2. Company figures. Search "[company] investor relations [quarter or fiscal year] earnings release" or "[company] annual report [year] pdf". For US-listed firms check SEC EDGAR. Earnings call transcripts are often on the IR page as well.
3. Market or country figures. Search the statistics office or regulator named in the article, or the original research firm's own press release.
4. Quotes from executives. Find the earnings call, interview or official blog post where the quote was made.

If the original is paywalled (for example a Bloomberg or FT story), put it on the article list for the user. Without it, cite the secondary report that summarises it, name the original and mark it "via [secondary outlet]".

## Official statistics and international data

| Source | Covers | Domain |
|---|---|---|
| Eurostat | EU statistics on economy, population, consumption, business | ec.europa.eu/eurostat |
| OECD Data Explorer | OECD countries, comparable indicators | data-explorer.oecd.org |
| World Bank Open Data | Country indicators worldwide | data.worldbank.org |
| IMF Data and World Economic Outlook | Macro, forecasts | data.imf.org, imf.org |
| ECB Data Portal | Euro area finance and money | data.ecb.europa.eu |
| UN Comtrade | International trade by product | comtradeplus.un.org |
| ILOSTAT | Labour markets | ilostat.ilo.org |
| European Commission | Market studies, competition decisions, sector reports | ec.europa.eu |
| INE Portugal, Pordata, Banco de Portugal BPstat | Portugal | ine.pt, pordata.pt, bpstat.bportugal.pt |
| Destatis, INSEE, ONS, INE Spain, Istat | Germany, France, UK, Spain, Italy | destatis.de, insee.fr, ons.gov.uk, ine.es, istat.it |
| US Census, BEA, BLS | United States | census.gov, bea.gov, bls.gov |

## Company sources

| Source | Covers | Where |
|---|---|---|
| Investor relations pages | Annual reports, investor presentations, earnings call transcripts, guidance | Search "[company] investor relations annual report [year]" |
| SEC EDGAR | 10-K, 20-F, 10-Q for US-listed firms | sec.gov/edgar |
| National registers | Filed accounts of private firms | Companies House (UK, free), Unternehmensregister (DE), CMVM (PT listed firms) |
| OpenCorporates | Basic company records worldwide | opencorporates.com |
| Company websites | Products, pricing pages, store counts, press releases | Official domain only |

Press releases from the company itself are tier 2 for facts about the company and tier 4 for claims about the market.

## Regulators and industry bodies

Competition authorities, sector regulators and industry associations publish market data that is often better than paid reports. Search "[industry] [country] regulator market report" or "[industry] association annual statistics". Examples for Portugal are ANACOM (telecom), ERSE (energy), Banco de Portugal (banking), Turismo de Portugal (tourism).

## Academic sources

| Source | Use |
|---|---|
| Scholarly connectors (Consensus, Scite, Elicit, SciSpace) | Use first if connected, they search and summarise papers |
| OpenAlex | Open index of papers with citation counts, api.openalex.org |
| Semantic Scholar | Paper search with citations and abstracts |
| Crossref | Verify DOIs and metadata |
| Unpaywall, CORE | Find legal free full texts |
| SSRN, NBER, IDEAS RePEc | Working papers in economics, finance, management |
| arXiv | Preprints in CS, economics, statistics |
| DOAJ | Open access journals |

Google Scholar blocks automated access. Do not fetch it. Give the user a Scholar search link instead when it would help.

Signals of a strong paper are a peer-reviewed journal, a high citation count for its age, and a known author or institution. Prefer the published version over the preprint when both exist.

## Institutional and think-tank research

ECB Economic Bulletin, IMF and OECD working papers, BIS, Bruegel, CEPR VoxEU, Brookings, PIIE, World Economic Forum reports. Tier 2.

McKinsey Global Institute, BCG, Bain, Deloitte Insights, PwC, Accenture research. Tier 3. Useful for frameworks and survey data, but often written to sell services. Name the firm when citing.

## News and business press

Search these before the open web. Use a domain filter or `site:` where the search tool supports it, otherwise add the outlet's name to the query. News is good for events, decisions and quotes. Trace market and company figures back to their original.

**Usually searchable for AI agents.** Bloomberg, CNBC, Forbes staff articles, Fortune, Harvard Business Review, Washington Post, Axios, Semafor, Handelsblatt, Nikkei Asia, TechCrunch. For Portugal Público, ECO and Jornal de Negócios. Some articles are still paywalled. If only the headline is visible, put the article on the list for the user.

**Often blocked for AI agents.** These outlets refuse many AI crawlers, including Claude's. Test each one once. A domain filter that includes a blocked outlet can make the whole search fail, so test them separately. If an outlet is blocked, use its search link for the article list in step 4 of the skill.

| Outlet | Strong for | Search link |
|---|---|---|
| New York Times | US business, tech, investigations | https://www.nytimes.com/search?query=[terms] |
| Financial Times | Companies, finance, Europe | https://www.ft.com/search?q=[terms] |
| Wall Street Journal | US companies, deals, markets | https://www.wsj.com/search?query=[terms] |
| The Economist | Background, industry analysis | https://www.economist.com/search?q=[terms] |
| Reuters | Fast facts, company news | https://www.reuters.com/site-search/?query=[terms] |

The Associated Press, BBC, The Guardian, FAZ, Der Spiegel, Les Echos, El País, Expansión, Expresso and The Verge are often blocked too.

An open article often names the original story, for example "first reported by the New York Times". That gives you a real headline or date for the list. Until the user provides the original, cite the article you read and mark it "via".

Forbes contributor posts, company blogs and market research press releases are not leading press.
