# Business Research

A skill for source-first business research. It starts with primary sources and leading business press, links every claim and checks every number in the finished report against its source. Built with Nova SBE students in mind, it also helps you identify relevant library databases and what to look up there, including sources such as Statista where appropriate.

## Install

Paste this into an agent that can use your computer, for example Claude Code or Codex.

```
Install the Business Research skill from https://emreayalp.com/downloads/business-research.zip
```

By hand, download **[business-research.zip](https://emreayalp.com/downloads/business-research.zip)** and do one of these.

- Claude app: open **Settings → Capabilities**, turn on **Code execution and file creation**, then upload the ZIP under **Customize → Skills**.
- Claude Code: unzip it into `~/.claude/skills/`.
- Codex: unzip it into `~/.agents/skills/`.

## Workflow

1. **Describe your project.** Share your research question, purpose, geography, timeframe and any sources you already have.
2. **Choose the approach.** The agent asks once about source types, depth and what you can log in to, then plans the research.
3. **Research in a fixed order.** Primary sources first, then leading business press, then the open web. Blogs only point to an original.
4. **Add the articles worth having.** Newspapers such as the New York Times and the Financial Times often block AI agents. The agent names the 3 to 5 articles or searches that would help most and how to get in. You upload the PDF or log in yourself, and it keeps researching in the meantime.
5. **Proof the finished report.** A separate agent reads the finished report as a critic and checks every number, date and quote against its source. Mistakes are corrected and checked once more. What stays unconfirmed is removed or marked as a gap.
6. **Get the report.** You receive findings with links, confidence levels, counter-evidence, gaps and a source list, plus useful library databases if you have access.

Access to library databases depends on your institution and its current licences. The skill does not bypass paywalls or log in for you. If your app can't start a second agent, the same agent does the final check itself and tells you so.

## How it's built

```
business-research/
├── SKILL.md                    the workflow the agent follows
└── references/
    ├── frameworks.md           sub-questions for each research type
    ├── open-sources.md         where to look, ranked by reliability
    ├── nova-sources.md         Nova SBE library database guidance
    └── proof-agent.md          brief for the critic that checks the report
```

Anyone can use the skill. The Nova SBE reference is used when you have Nova SBE library access.
