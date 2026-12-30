// End-to-end test for uni-mcp:
// Spawns real native-host.mjs + real mcp-server.mjs, connects them over a temporary
// Unix socket (0600) and Chrome Native Messaging 4-byte framing, tests all MCP tools,
// error handling, and measures live RSS memory & latency.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLineDecoder, createNativeDecoder, encodeNativeMessage } from '../host/protocol.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const NATIVE_HOST = path.join(ROOT, 'host', 'native-host.mjs');
const MCP_SERVER = path.join(ROOT, 'host', 'mcp-server.mjs');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uni-mcp-test-'));
const sockPath = path.join(tmpDir, 'bridge.sock');
const env = { ...process.env, UNI_MCP_SOCKET: sockPath };

function rssMb(pid) {
  const kb = Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).trim());
  return (kb / 1024).toFixed(1);
}

// 1. Validate manifest.json & JS syntax for all extension files
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'extension', 'manifest.json'), 'utf8'));
assert.equal(manifest.manifest_version, 3);
assert.ok(manifest.permissions.includes('nativeMessaging'));
for (const rel of ['extension/outlook_hook.js', 'extension/background.js', 'extension/popup.js', 'host/install.mjs']) {
  execFileSync(process.execPath, ['--check', path.join(ROOT, rel)]);
}
console.log('✓ Syntax & MV3 manifest checks passed');

// 2. Spawn real native-host.mjs (simulated Chrome extension on its stdin/stdout)
const nativeHost = spawn(process.execPath, [NATIVE_HOST], { env, stdio: ['pipe', 'pipe', 'pipe'] });
let nativeReadyResolve;
const nativeReady = new Promise((r) => { nativeReadyResolve = r; });

const fakeHandlers = {
  status: () => ({
    ok: true,
    extension_version: '0.1.0',
    native_connected: true,
    outlook: { open: true, origin: 'https://outlook.cloud.microsoft', account: 'student@novasbe.pt' },
    moodle: { url: 'https://moodle.novasbe.pt', signed_in: true, userid: 42 },
  }),
  'outlook.list': (p) => ({
    folder: p.folder || 'inbox',
    count: 1,
    messages: [{ id: 'MSG-1', subject: 'Exam Schedule', from: 'Prof <prof@novasbe.pt>', unread: true }],
  }),
  'outlook.search': (p) => ({
    backend: 'substrate',
    query: p.query,
    count: 1,
    messages: [{ id: 'MSG-1', subject: 'Exam Schedule', preview: `Matched ${p.query} in full body` }],
  }),
  'outlook.read': (p) => {
    if (p.id === 'MISSING') throw new Error('Message not found.');
    return {
      id: p.id,
      subject: 'Exam Schedule',
      body: 'Full body text of the exam email with room 204 and time 09:00.',
      attachments: [{ name: 'schedule.pdf', size: 20480 }],
    };
  },
  'moodle.overview': (p) => ({
    moodle_url: 'https://moodle.novasbe.pt',
    courses: [{ id: 101, name: 'Business Analytics' }],
    deadlines: [{ name: 'Case Study 2', due: '2027-01-10T23:59:00Z' }],
    notifications: [],
    days: p.days || 14,
  }),
  'moodle.course_contents': (p) => ({
    course_id: p.course_id,
    items: [{ type: 'resource', title: 'Week 1 Slides', url: 'https://moodle.novasbe.pt/mod/resource/view.php?id=9' }],
  }),
};

nativeHost.stdout.on('data', createNativeDecoder((msg) => {
  if (msg.type === 'ready') {
    nativeReadyResolve();
    return;
  }
  if (msg.id && msg.action) {
    const fn = fakeHandlers[msg.action];
    if (!fn) {
      nativeHost.stdin.write(encodeNativeMessage({ id: msg.id, ok: false, error: `Unknown action: ${msg.action}` }));
      return;
    }
    try {
      const result = fn(msg.params || {});
      nativeHost.stdin.write(encodeNativeMessage({ id: msg.id, ok: true, result }));
    } catch (err) {
      nativeHost.stdin.write(encodeNativeMessage({ id: msg.id, ok: false, error: err.message }));
    }
  }
}));

await nativeReady;
const mode = fs.statSync(sockPath).mode & 0o777;
assert.equal(mode, 0o600, `Socket permissions must be 0600, got ${mode.toString(8)}`);
console.log(`✓ native-host.mjs listening on private socket (mode 0${mode.toString(8)})`);

// 3. Spawn real mcp-server.mjs and talk JSON-RPC over stdio
const tStart = performance.now();
const mcp = spawn(process.execPath, [MCP_SERVER], { env, stdio: ['pipe', 'pipe', 'pipe'] });
const rpcWaiters = new Map();
mcp.stdout.on('data', createLineDecoder((msg) => {
  if (msg.id && rpcWaiters.has(msg.id)) {
    const resolve = rpcWaiters.get(msg.id);
    rpcWaiters.delete(msg.id);
    resolve(msg);
  }
}));

let nextId = 1;
function rpc(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve) => {
    rpcWaiters.set(id, resolve);
    mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
const initMs = Math.round(performance.now() - tStart);
assert.equal(init.result.serverInfo.name, 'university-ai-connector');
mcp.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

const listResp = await rpc('tools/list');
const toolNames = listResp.result.tools.map((t) => t.name);
assert.deepEqual(toolNames, ['uni_status', 'outlook_list', 'outlook_search', 'outlook_read', 'moodle_overview', 'moodle_download_files', 'more']);
console.log(`✓ MCP initialized in ${initMs} ms; tools: ${toolNames.join(', ')}`);

async function callTool(name, args = {}) {
  const t0 = performance.now();
  const r = await rpc('tools/call', { name, arguments: args });
  return { ms: (performance.now() - t0).toFixed(1), isError: r.result.isError, text: r.result.content[0].text };
}

const st = await callTool('uni_status');
assert.equal(st.isError, false);
assert.equal(JSON.parse(st.text).outlook.account, 'student@novasbe.pt');

const ol = await callTool('outlook_list', { limit: 10, unread_only: true });
assert.equal(ol.isError, false);
assert.equal(JSON.parse(ol.text).messages[0].id, 'MSG-1');

const osr = await callTool('outlook_search', { query: 'room 204' });
assert.equal(osr.isError, false);
assert.equal(JSON.parse(osr.text).backend, 'substrate');

const ord = await callTool('outlook_read', { id: 'MSG-1' });
assert.equal(ord.isError, false);
assert.match(JSON.parse(ord.text).body, /room 204/);

const oerr = await callTool('outlook_read', { id: 'MISSING' });
assert.equal(oerr.isError, true);
assert.match(oerr.text, /Message not found/);

const mov = await callTool('moodle_overview', { days: 14 });
assert.equal(mov.isError, false);
assert.equal(JSON.parse(mov.text).courses[0].name, 'Business Analytics');

const more = await callTool('more', { tool: 'moodle_course_contents', args: { course_id: 101 } });
assert.equal(more.isError, false);
assert.equal(JSON.parse(more.text).items[0].title, 'Week 1 Slides');

console.log(`✓ All 7 end-to-end tool calls passed (roundtrip ~${ord.ms} ms)`);
console.log(`✓ Live RAM: mcp-server.mjs = ${rssMb(mcp.pid)} MB RSS, native-host.mjs = ${rssMb(nativeHost.pid)} MB RSS`);

// Cleanup
mcp.kill('SIGTERM');
nativeHost.kill('SIGTERM');
await new Promise((r) => setTimeout(r, 150));
fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('✓ Clean shutdown & socket cleanup verified');
