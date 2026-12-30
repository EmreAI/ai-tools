# Install the University AI Connector (instructions for your AI agent)

Follow these steps to install the **University AI Connector** (read-only Outlook Web + Moodle browser extension and local MCP server) for the user. Downloads write to the local Downloads folder only when requested. Do not download course files during installation.

## 1. Check Node.js
Check whether Node.js 18 or newer is installed (`node -v`).
If Node.js is missing or older than v18, ask the user before installing it (e.g. `brew install node` on macOS).

## 2. Download and unpack
Download the release ZIP and extract it to a permanent local folder:

- macOS / Linux: `~/.local/share/university-ai-connector`
- Windows is not supported by this installer.

```sh
BASE="$HOME/.local/share"
INSTALL_DIR="$BASE/university-ai-connector"
mkdir -p "$BASE"
curl -fsSL "https://emreayalp.com/downloads/university-ai-connector.zip" -o "$BASE/university-ai-connector.zip"
unzip -oq "$BASE/university-ai-connector.zip" -d "$BASE"
rm -f "$BASE/university-ai-connector.zip"
```

If `$INSTALL_DIR/uni-mcp` exists, it is an older version. Follow all steps below so the browser and the AI client use the new folder, then ask the user if you may delete the old one.

## 3. Register the local Native Messaging host
Run the zero-dependency installer (automatically detects Chrome, Arc, Brave, Edge, and Chromium):

```sh
node "$INSTALL_DIR/host/install.mjs"
```

## 4. Add the MCP server to your AI client
Find the stable Node binary path (prefer `/opt/homebrew/bin/node` on Apple Silicon macOS, otherwise `which node`):

```sh
NODE_BIN="$([ -x /opt/homebrew/bin/node ] && echo /opt/homebrew/bin/node || which node)"
SERVER="$INSTALL_DIR/host/mcp-server.mjs"
```

Then register the server as `uni` in the client the user works with.

- Claude Code: `claude mcp add --scope user uni -- "$NODE_BIN" "$SERVER"`
- Codex: `codex mcp add uni -- "$NODE_BIN" "$SERVER"`
- Any other MCP client: add a local stdio server with `$NODE_BIN` as the command and `$SERVER` as its only argument. Use absolute paths and keep the other entries in the config file.

## 5. Open the extension folder for the user
Chrome requires one manual click to load an unpacked extension for security. Open the ready-to-load `extension` folder for the user so they do not have to hunt for it:

- macOS: `open "$INSTALL_DIR"`
- Linux: `xdg-open "$INSTALL_DIR"`

Then give the user these exact 3 clicks:
1. Open `chrome://extensions` (or `arc://extensions`, `brave://extensions`, `edge://extensions`).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the **`extension`** folder that just opened (or drag the `extension` folder onto the extensions page).

## 6. Verify
Once the user confirms the extension is loaded (and they are signed in to Outlook / Moodle in their browser), tell them to start a new chat so the client loads the server (in Claude Code, `/mcp` → `uni` → Reconnect also works), then call `uni_status` to confirm **MCP**, **Outlook**, and **Moodle** are connected.

If the user uses a Moodle other than Nova SBE, tell them to click the **University AI Connector** icon in Chrome → **Settings** → enter their Moodle URL → **Save**.
