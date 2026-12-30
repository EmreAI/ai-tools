#!/usr/bin/env node
// Registers the uni-mcp Chrome Native Messaging host for all installed Chromium browsers
// (Chrome, Arc, Brave, Edge, Chromium) on macOS / Linux.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTENSION_ID, HOST_NAME, ensurePrivateDir, stateDir } from './protocol.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const NATIVE_HOST_JS = path.join(__dirname, 'native-host.mjs');
const MCP_SERVER_JS = path.join(__dirname, 'mcp-server.mjs');
const NODE_BIN = fs.existsSync('/opt/homebrew/bin/node') ? '/opt/homebrew/bin/node' : process.execPath;

function nativeHostDirs() {
  const home = os.homedir();
  if (process.platform === 'darwin') {
    const appSupport = path.join(home, 'Library', 'Application Support');
    return [
      ['Google Chrome', path.join(appSupport, 'Google', 'Chrome', 'NativeMessagingHosts')],
      ['Arc', path.join(appSupport, 'Arc', 'User Data', 'NativeMessagingHosts')],
      ['Brave', path.join(appSupport, 'BraveSoftware', 'Brave-Browser', 'NativeMessagingHosts')],
      ['Microsoft Edge', path.join(appSupport, 'Microsoft Edge', 'NativeMessagingHosts')],
      ['Chromium', path.join(appSupport, 'Chromium', 'NativeMessagingHosts')],
    ];
  }
  const cfg = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
  return [
    ['Google Chrome', path.join(cfg, 'google-chrome', 'NativeMessagingHosts')],
    ['Brave', path.join(cfg, 'BraveSoftware', 'Brave-Browser', 'NativeMessagingHosts')],
    ['Microsoft Edge', path.join(cfg, 'microsoft-edge', 'NativeMessagingHosts')],
    ['Chromium', path.join(cfg, 'chromium', 'NativeMessagingHosts')],
  ];
}

// Chrome starts native hosts with a minimal PATH (often missing /opt/homebrew/bin),
// so we write a tiny executable wrapper that invokes the exact Node binary directly.
function writeWrapper() {
  const dir = stateDir();
  ensurePrivateDir(dir);
  const wrapperPath = path.join(dir, 'run-native-host.sh');
  const script = `#!/bin/sh\nexec "${NODE_BIN}" "${NATIVE_HOST_JS}" "$@"\n`;
  fs.writeFileSync(wrapperPath, script, { mode: 0o700 });
  fs.chmodSync(wrapperPath, 0o700);
  fs.chmodSync(NATIVE_HOST_JS, 0o755);
  fs.chmodSync(MCP_SERVER_JS, 0o755);
  return wrapperPath;
}

function main() {
  const extId = process.argv[2] || EXTENSION_ID;
  const wrapperPath = writeWrapper();
  const manifest = {
    name: HOST_NAME,
    description: 'Uni MCP local bridge for Outlook Web and Moodle',
    path: wrapperPath,
    type: 'stdio',
    allowed_origins: [`chrome-extension://${extId}/`],
  };

  const installed = [];
  for (const [label, dir] of nativeHostDirs()) {
    const parent = path.dirname(dir);
    if (!fs.existsSync(parent)) continue;
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, `${HOST_NAME}.json`);
    fs.writeFileSync(target, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    installed.push({ label, target });
  }

  console.log(`Native host wrapper: ${wrapperPath}`);
  console.log(`Extension ID:        ${extId}`);
  if (installed.length === 0) {
    console.log('No supported Chromium browser profiles detected.');
  } else {
    console.log('Registered Native Messaging manifests:');
    for (const item of installed) {
      console.log(`  - ${item.label}: ${item.target}`);
    }
  }
  console.log('\nNext step (load extension):');
  console.log(`  1. Open chrome://extensions (or arc://extensions / brave://extensions)`);
  console.log(`  2. Enable "Developer mode" -> "Load unpacked" -> select:`);
  console.log(`     ${path.resolve(__dirname, '..', 'extension')}`);
  console.log('\nAdd the MCP server to your AI client, for example:');
  console.log(`  claude mcp add --scope user uni -- "${NODE_BIN}" "${MCP_SERVER_JS}"`);
  console.log(`  codex mcp add uni -- "${NODE_BIN}" "${MCP_SERVER_JS}"`);
}

main();
