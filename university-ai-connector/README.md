# University AI Connector

Connects your AI to **Outlook Web** and **Moodle** through your browser. It searches full emails, opens course pages, lists deadlines and downloads course files. It works with Claude, Codex and other MCP clients. Access to both accounts is read-only.

- Uses the logins you already have in Chrome, Arc, Brave or Edge, subject to your university's access policies
- Stores no extra passwords or tokens on disk
- Needs Node.js 18 or newer and no npm packages
- Runs on macOS and Linux

## Install

Paste this into an agent that can use your computer, for example Claude Code or Codex.

```
Install the University AI Connector from https://emreayalp.com/install/university-ai-connector.md
```

It follows [INSTALL.md](INSTALL.md). You only load the extension at the end, because the browser asks you to do that yourself.

### By hand

1. Download [university-ai-connector.zip](https://emreayalp.com/downloads/university-ai-connector.zip) and unzip it to a folder that stays, for example `~/.local/share/`.
2. Register the local bridge. It finds Chrome, Arc, Brave and Edge by itself.
   ```sh
   node ~/.local/share/university-ai-connector/host/install.mjs
   ```
3. Open `chrome://extensions` (or `arc://`, `brave://`, `edge://`), turn on **Developer mode**, click **Load unpacked** and choose the `extension` folder.
4. Add the server to your AI client. Use absolute paths.
   - Claude Code: `claude mcp add --scope user uni -- "$(which node)" "$HOME/.local/share/university-ai-connector/host/mcp-server.mjs"`
   - Codex: `codex mcp add uni -- "$(which node)" "$HOME/.local/share/university-ai-connector/host/mcp-server.mjs"`
   - Other clients: add a local stdio server with `node` as the command and `mcp-server.mjs` as its argument.
5. If your university uses a different Moodle than Nova SBE, open the extension popup, go to **Settings**, enter your Moodle address and save.

## Inside a Moodle course

Ask your AI to open a course and find the instructions for your next assignment.

> Open my Technology Strategy course, list the resources and read the course page. Summarize the instructions and link to the original materials.

The AI gets the course ID from `moodle_overview`, calls `moodle_course_contents` to find activities and file links, then reads the text of linked Moodle pages with `moodle_read_page`. The last two tools are available through `more` by default.

## Download course files

> Download the lecture slides from Technology Strategy and tell me where you saved them.

> Download the folders and assignment attachments from my Optimization course. Keep the subfolders and list anything you could not save.

The AI gets the course ID and the resource IDs for files, folders and assignments from Moodle. It passes the selected IDs to `moodle_download_files` or uses `all: true` for the whole course.

Files go to `~/Downloads/Moodle/Course-<id>/`. Individual files have an ID prefix. Folders keep their original hierarchy under `Folder-<id>/`. Instructor attachments go in `Assignment-<id>/`. The connector leaves existing files untouched and returns local paths, skips and errors to the AI.

- Each call handles up to 50 files of up to 100 MiB each. If the result includes `next_offset`, repeat the same selection with that value as `offset`.
- Downloads include supported files linked from standard Moodle File, Folder and Assignment pages on your configured site. Personal submissions, feedback files and external storage links are excluded.
- Downloads run on request. The connector does not open files, submit coursework or change grades.

**Updating an existing installation** Replace the extension and host files together, reload the unpacked extension in Chrome, then reconnect the MCP server in your AI client.

## Tools

| Tool | What it does |
|---|---|
| `uni_status` | Connection status of MCP, Outlook, and Moodle |
| `outlook_list` | List recent emails (`inbox`, `sent`, `drafts`, `archive`, `deleted`, `junk`, or folder id) |
| `outlook_search` | Full-text search across subject, sender, **body**, and attachments |
| `outlook_read` | Read complete email body (clean text, optional HTML), headers, recipients, and attachments |
| `moodle_overview` | One-call Moodle overview: active courses, upcoming deadlines, recent notifications |
| `moodle_download_files` | Save files, nested folders and instructor attachments locally |
| `more` | `outlook_folders`, `outlook_thread`, `moodle_courses`, `moodle_deadlines`, `moodle_course_contents`, `moodle_notifications`, `moodle_read_page` |

Set `UNI_MCP_ALL_TOOLS=1` to expose every tool individually.

## Privacy & Security

- **Account access is read-only.** The download tool writes files locally.
- **Local bridge:** the connector runs on your computer. Your AI client receives requested content and may send it to its model provider.
- **No open network ports:** uses Chrome Native Messaging (stdio pipe) and a local Unix socket (`0600`, current user only).
- **No credentials on disk:** Outlook session headers live strictly in browser RAM (`chrome.storage.session`) and are cleared when the browser closes.
