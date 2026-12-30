# STE Answers

A skill that makes answers short, direct and easy to read. It uses the rules of **ASD-STE100 Simplified Technical English**, the controlled language that aircraft maintenance manuals have used since the 1980s.

## Why

Long AI answers cause reading fatigue. After the tenth answer with three headings, a summary and a list of offers, you stop reading closely. You skim. Then you accept what the agent says without checking it, or you lose the energy to keep working. The problem is not the content. It is the effort the text costs you.

Aviation solved this decades ago. A mechanic who misreads a manual can cause an accident, so the manuals follow strict rules: short sentences, one instruction per sentence, one word for one meaning. This skill gives the agent the same rules.

## Install

Paste this into an agent that can use your computer, for example Claude Code or Codex.

```
Install the STE Answers skill from https://emreayalp.com/downloads/ste-answers.zip
```

By hand, download **[ste-answers.zip](https://emreayalp.com/downloads/ste-answers.zip)** and do one of these.

- Claude app: open **Settings → Capabilities**, turn on **Code execution and file creation**, then upload the ZIP under **Customize → Skills**.
- Claude Code: unzip it into `~/.claude/skills/`.
- Codex: unzip it into `~/.agents/skills/`.

**Always on:** a skill loads only when your request matches. To get STE answers in every chat, add one line to your Claude preferences (or to `CLAUDE.md` in Claude Code): `Answer in ASD-STE100 Simplified Technical English. Use the ste-answers skill.`

## What it does

1. **Answer first.** The first sentence contains the answer. No "Great question", no plan of what follows.
2. **Short sentences.** 20 words or fewer for steps, 25 for explanations. One instruction or one fact per sentence.
3. **Active voice.** Every sentence says who does what.
4. **One word, one meaning.** If it is a "folder", it stays a "folder".
5. **Warnings before the step.** You read the risk before you run the command.
6. **No filler.** No closing summary, no "I hope this helps", no marketing words.
7. **Nothing becomes false.** Real uncertainty stays in the text. Code, numbers and quotes stay untouched.

It works in German and other languages too, with the same rules. It stays off for creative writing and texts in your own voice.

## Credits

Inspired by Ruben Hassid's "Use ASD-STE100" prompt tip and by the open skills [AminBlg/SimpleEnglish](https://github.com/AminBlg/SimpleEnglish) and [danyuchn/asd-ste100-skill](https://github.com/danyuchn/asd-ste100-skill). The rules are restated in my own words. ASD-STE100 is a standard of ASD (Aerospace, Security and Defence Industries Association of Europe), free at [asd-ste100.org](https://www.asd-ste100.org). This skill is not affiliated with ASD.
