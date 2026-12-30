# Moodle MCP (old version)

**The [University AI Connector](../university-ai-connector/) replaces this server and also reads Outlook.** This version still makes sense on Windows and for grades.

An MCP server that lets Claude read your Moodle. It covers courses, files, grades, deadlines, feedback, forums and messages. Ask *"What's due this week?"* or *"Download all slides from Week 3"* and Claude looks it up for you.

It uses Moodle's official web service API, the same one the Moodle mobile app uses. It only reads: it never submits assignments, posts in forums or sends messages. Tested with Nova SBE's Moodle, and it should work with any Moodle site that allows the Moodle app.

## What you can ask

- *"Download everything new from this week."*
- *"What's new in my courses since last week?"*
- *"Which assignments are due in the next 14 days, and have I submitted them?"*
- *"Show my grades in Corporate Finance."*
- *"What feedback did I get on my last assignment?"*
- *"Download all files from Week 2 of Marketing."*
- *"Summarise the latest announcements in all my courses."*

## Tools

The server is built to be light. Claude only loads five everyday tools plus one `more` tool, about 1,100 tokens instead of 3,700 for 23 separate tools. The common questions ("what's new?", "what's due?", "download Week 3") take a single call.

| Tool | What it does |
|---|---|
| `whats_new` | New or changed files, activities and forum posts in the last days (default 7), across all current courses. `download=true` saves the new files straight away |
| `upcoming_deadlines` | Deadlines from the Moodle timeline |
| `download_files` | Download a whole section (e.g. "Week 2"), folder or course into `~/Downloads/Moodle/<Course>/<Section>/…`. Files you already have are skipped |
| `list_courses` | Your enrolled courses with their ids |
| `get_course_contents` | Sections, activities and files of a course |
| `more` | Everything else, called by name: `list_assignments`, `assignment_feedback`, `get_grades`, `quiz_results`, `quiz_attempt_review`, `course_progress`, `calendar_events`, `list_forum_posts`, `read_discussion`, `read_page`, `notifications`, `list_messages`, `read_conversation`, `search_courses`, `find_syllabus`, `download_syllabus` (Nova SBE), `download_file`, `site_info` |

To expose all 23 tools separately instead, set `MOODLE_ALL_TOOLS=1`.

## Install

Paste this into Claude Code (the **Code** tab in the Claude desktop app, or `claude` in a terminal). Regular chats cannot install software on your computer.

```
Install the Moodle server from https://emreayalp.com/install/moodle.md
```

It follows [INSTALL.md](INSTALL.md) and opens Moodle in your browser. Log in. On the page with the **Continue** button, do not click it, because it is meant for the Moodle phone app. Right-click it and copy the link. The setup notices the copied link, finishes and clears your clipboard, so your login never appears in the chat.

### By hand

You need Python 3.10 or newer.

1. Download [moodle-mcp.zip](https://emreayalp.com/downloads/moodle-mcp.zip) and unzip it into your home folder.
2. Install the packages.
   ```sh
   cd ~/moodle-mcp && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
   ```
   On Windows: `cd $env:USERPROFILE\moodle-mcp; py -m venv .venv; .venv\Scripts\pip install -r requirements.txt`
3. Log in with your Moodle address. This also adds the server to the Claude desktop app and Claude Code.
   ```sh
   .venv/bin/python get_token.py https://moodle.novasbe.pt --login
   ```
   On Windows: `.venv\Scripts\python get_token.py https://moodle.novasbe.pt --login`
4. Quit and reopen the Claude desktop app, or start a new Claude Code session.

If there is no **Continue** page or the login fails, your university has probably turned off access for the Moodle app. Look in Moodle under *Profile → Preferences → Security keys*, or ask Moodle support.

## Your token

The token gives read access to your Moodle account. Treat it like a password.

- The standard installer stores it in your local Claude config. The optional Chrome sign-in below saves renewed tokens in a private local file shared by MCP sessions for that Moodle site.
- The server only sends it to the Moodle address you set, and only downloads files from that site.
- Don't share your Claude config. If a token leaks, reset it in Moodle under *Profile → Preferences → Security keys*.

### Renew the token through Chrome

If your Moodle token expires frequently, set up automatic renewal in the Python environment used by the MCP server. This requires Google Chrome.

```sh
python -m pip install playwright filelock
python browser_auth.py https://moodle.your-university.edu
```

Sign in once in the dedicated Chrome window. The setup closes the window after Moodle verifies the token. When Moodle rejects a token, the MCP uses that Chrome profile to request a new one, saves it, and retries the tool call. Your university can still require a fresh sign-in or MFA. Run the second command again when that happens.

## Settings

| Variable | Meaning |
|---|---|
| `MOODLE_URL` | Your Moodle address, e.g. `https://moodle.your-university.edu` |
| `MOODLE_TOKEN` | Your token, set by the installer |
| `MOODLE_DOWNLOAD_DIR` | Optional download folder (default `~/Downloads/Moodle`) |
| `MOODLE_ALL_TOOLS` | Optional; `1` lists every tool separately instead of behind `more` |

After changing `server.py`, restart the server: open a new chat, or in Claude Code run `/mcp` → moodle → Reconnect.

## How it's built

```
moodle-mcp/
├── server.py                 the MCP server: 5 core tools + `more` for 18 others
├── get_token.py              logs you in and adds the server to Claude
├── browser_auth.py           optional Chrome sign-in and automatic token renewal
├── INSTALL.md                the steps your AI follows to install it
└── requirements.txt          mcp and httpx
```
