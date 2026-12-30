#!/usr/bin/env node
// Chrome Native Messaging host for uni-mcp.
// Spawned by Chrome/Arc/Brave/Edge via chrome.runtime.connectNative("com.emreai.uni_mcp").
// Bridges Native Messaging stdin/stdout <-> private Unix socket (0600) for local MCP servers.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {
  createLineDecoder,
  createNativeDecoder,
  encodeNativeMessage,
  ensurePrivateDir,
  socketPath,
} from './protocol.mjs';

const sockPath = socketPath();
const pending = new Map(); // requestId -> { client, timer }
let shuttingDown = false;

function sendToExtension(msg) {
  if (shuttingDown) return;
  try {
    process.stdout.write(encodeNativeMessage(msg));
  } catch (err) {
    process.stderr.write(`[uni-mcp native-host] write failed: ${err.message}\n`);
  }
}

function sendToClient(client, msg) {
  if (!client || client.destroyed || !client.writable) return;
  try {
    client.write(JSON.stringify(msg) + '\n');
  } catch { /* ignore */ }
}

function failRequest(id, error) {
  const entry = pending.get(id);
  if (!entry) return;
  clearTimeout(entry.timer);
  pending.delete(id);
  sendToClient(entry.client, { id, ok: false, error: String(error) });
}

// 1. Listen for responses from the browser extension over Native Messaging stdin
const onNativeChunk = createNativeDecoder(
  (msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ping') {
      sendToExtension({ type: 'pong', ts: Date.now() });
      return;
    }
    if (msg.type === 'hello') {
      sendToExtension({ type: 'hello_ack', pid: process.pid, socket: sockPath });
      return;
    }
    const id = msg.id;
    if (id && pending.has(id)) {
      const entry = pending.get(id);
      clearTimeout(entry.timer);
      pending.delete(id);
      sendToClient(entry.client, {
        id,
        ok: Boolean(msg.ok),
        result: msg.result,
        error: msg.error,
      });
    }
  },
  (err) => {
    process.stderr.write(`[uni-mcp native-host] decode error: ${err.message}\n`);
  },
);

process.stdin.on('data', onNativeChunk);
process.stdin.on('end', () => cleanup(0));
process.stdin.on('error', () => cleanup(1));

// 2. Expose private local IPC socket for MCP clients (0600, current user only)
if (process.platform !== 'win32') {
  ensurePrivateDir(path.dirname(sockPath));
  try { fs.unlinkSync(sockPath); } catch { /* ignore */ }
}

const server = net.createServer((client) => {
  client.setEncoding('utf8');
  const decode = createLineDecoder(
    (req) => {
      if (!req || typeof req !== 'object' || !req.id) return;
      if (req.action === '_bridge_ping') {
        sendToClient(client, { id: req.id, ok: true, result: { pid: process.pid, connected: true } });
        return;
      }
      const timeoutMs = Math.min(Math.max(Number(req.timeoutMs) || 30_000, 2_000), 90_000);
      const timer = setTimeout(() => failRequest(req.id, 'Browser extension request timed out.'), timeoutMs);
      pending.set(req.id, { client, timer });
      try {
        sendToExtension({ id: req.id, action: req.action, params: req.params || {} });
      } catch (err) {
        failRequest(req.id, err.message);
      }
    },
    (err) => {
      process.stderr.write(`[uni-mcp native-host] client parse error: ${err.message}\n`);
    },
  );
  client.on('data', decode);
  client.on('close', () => {
    for (const [id, entry] of pending) {
      if (entry.client === client) {
        clearTimeout(entry.timer);
        pending.delete(id);
      }
    }
  });
});

server.on('error', (err) => {
  process.stderr.write(`[uni-mcp native-host] socket error: ${err.message}\n`);
  cleanup(1);
});

server.listen(sockPath, () => {
  if (process.platform !== 'win32') {
    try { fs.chmodSync(sockPath, 0o600); } catch { /* ignore */ }
  }
  sendToExtension({ type: 'ready', pid: process.pid });
});

function cleanup(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const [id] of pending) failRequest(id, 'Browser disconnected.');
  try { server.close(); } catch { /* ignore */ }
  if (process.platform !== 'win32') {
    try { fs.unlinkSync(sockPath); } catch { /* ignore */ }
  }
  process.exit(code);
}

process.on('SIGINT', () => cleanup(0));
process.on('SIGTERM', () => cleanup(0));
