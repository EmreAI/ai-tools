---
name: business-research
description: Source-first research for business school projects, reports, cases and presentations. Use for strategy and decision analysis, market sizing, market entry, company or competitor analysis, industry overviews, business concept validation and literature reviews. Searches primary sources and leading business press first, asks the user for the few paywalled articles worth having, and has a proof agent check every number in the finished report against its source. Includes optional Nova SBE library lookups. Triggers on "research", "find sources", "market analysis", "analyse company X", "strategy of X", "data for my report".
---

# Business Research

Research a demanding professor or a consulting partner would accept. The user wants depth, primary sources and clickable evidence, with little work on their side. Write in the user's language.

## Core rules

1. **Primary over secondary.** Trace every number found in press or on a blog to its original (annual report, filing, earnings release, official statistic) and cite that. If the original cannot be found, cite the secondary source and say so.
2. **Every claim carries a link** to the exact page or PDF it comes from, never to a homepage. Links come from search or fetch results only. Never guess a URL or a DOI.
3. **Every number has a date and a unit.** Mark estimates and your own calculations [E] and show the calculation. Drop a number without a source.
4. **Read before you cite.** Open the page or PDF. Search snippets are not evidence.
5. **Respect access.** No passwords, no paywall workarounds, no caches or mirrors. Paywalled articles come from the user (step 4).
6. **No filler.** Explain what the numbers mean, but skip generic intros.

## Step 1. Ask once

Infer the research type, purpose, geography and time frame from the request. Then ask one round of questions, with a question tool such as AskUserQuestion if there is one. Skip what the user already said.

1. Multi-select. "Which kinds of sources do you want?" Data and statistics. Company sources. News and business press. Academic papers.
2. "How deep should this go?" Quick scan, Project (recommended) or Deep dive.
3. Multi-select. "What can you log in to? I can then ask you for specific articles that I can't open myself." Nova SBE library. Another university library. Newspaper subscriptions (which ones?). Nothing.

If the user skips the questions, use all source types except academic papers, Project depth and no logins.

| | Quick scan | Project | Deep dive |
|---|---|---|---|
| Sub-questions | 2 to 3 | 5 to 7 | 8 to 12 |
| Searches in total | about 10 | 30 to 50 | 80 to 120 |
| Sources per sub-question | 2 | 3 to 5, at least 2 primary | 6 to 10, at least 4 primary |

## Step 2. Plan

Pick the framework that fits from `references/frameworks.md` and adapt it. Write the sub-questions and note for each one which primary sources must be checked. Show the plan in at most eight lines and start. Only a Deep dive waits for approval.

## Step 3. Search in this order

Do the research yourself, one sub-question at a time. Use research subagents only if the user asks for them.

Read `references/open-sources.md` first. For each sub-question, go down the list and move on only when a level has nothing more to give.

1. **Primary sources.** Investor relations pages, filings, regulators, statistics offices. Academic papers, if selected.
2. **Leading press**, if selected. Search the outlets in open-sources.md by name or with a domain filter before any open search.
3. **Open web.** Consulting reports, industry associations, trade press. Blogs, SEO pages, Statista and Wikipedia only point to an original and are never cited.

Keep notes while you work. One line per fact with value, unit, date, URL and the passage that supports it. When sources disagree, keep both and prefer the more primary one. A sub-question is done when it has its minimum sources, or when three searches in a row add nothing new.

## Step 4. Ask for articles

Many leading newspapers block AI agents, so their best articles will be missing from your results. After the first pass over all sub-questions, send the user a short list of the 3 to 5 articles that would improve the report most. For each one give

- outlet, headline, date and link, if a source you read names the article. Otherwise a filled-in search link from open-sources.md. Never invent a headline.
- which gap it closes, in one sentence.
- how to get in, using the logins from step 1. For Nova SBE see `references/nova-sources.md`.

Offer two ways: the user uploads the PDF or pastes the text, or, if you can control the user's own browser, the user logs in and you read the listed articles there. Open only those articles, never download in bulk and never type credentials.

Keep researching without waiting. Use what arrives before the report is done, and list the rest at the end of the report. If no article would clearly help, skip this step.

## Step 5. Write the report

Write the full report to a file first. It is a draft until step 6 is done.

1. **Bottom line.** Five to eight sentences that answer the main question.
2. **Findings by sub-question.** Facts with numbers, what they mean, a confidence tag, and a table wherever figures are compared. Every paragraph, bullet and table row ends with its source, as in `([Microsoft, Annual Report FY2026, 30.07.2026](https://...))`.
3. **Synthesis.** The analysis across sub-questions, built on the framework.
4. **Counter-evidence.** The strongest arguments against the main conclusion. Search for them on purpose in Project and Deep dive.
5. **Gaps.** What could not be answered and why, plus the articles from step 4 that are still missing.
6. **University databases.** Only if the user has access and a database would clearly close a gap. At most five lookups with login link, search terms and what to export. For Nova SBE use `references/nova-sources.md`.
7. **Sources.** Grouped into primary, secondary and estimates.

Confidence is high with two independent primary sources, medium with one primary or several secondary sources, low with a single secondary source or an estimate.

## Step 6. Proof the finished report

Every report goes through this step, at every depth. Start one proof agent with the brief in `references/proof-agent.md`. Use the strongest model available, for example Opus in Claude Code. It reads the finished report as a hostile critic and checks every number, date, quote and named fact against its source.

1. Correct every finding in the report. Fix the value, replace the source, soften the claim or delete it. If a corrected number supports a conclusion, revise the conclusion too.
2. Send the same agent the corrected passages for one second check.
3. Remove whatever is still unconfirmed, or move it to Gaps and say that it is unconfirmed.

If you cannot start an agent, take the critic's role yourself. Go through the brief line by line and open every source again.

## Step 7. Deliver

Deliver the checked report as a document the user can open. Use an artifact or online document if available, otherwise a Word file, otherwise Markdown. Respect any format the user names.

In the chat, give two or three sentences with the answer, then the result of the proof, for example "64 facts checked, 5 corrected, 2 removed". Report only counts the proof agent returned. If you did the check yourself, say so.

When the user later sends articles or database exports, update the affected findings, proof the changed passages and say what changed.
