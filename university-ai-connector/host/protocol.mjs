// Shared constants and framing helpers for uni-mcp (zero dependencies).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const HOST_NAME = 'com.emreai.uni_mcp';
export const EXTENSION_ID = 'nnboiclllnppohenlikkfeencdoalphg';
export const MAX_NATIVE_MESSAGE_BYTES = 1024 * 1024 - 4096; // Stay under Chrome's 1 MB native messaging limit

export function stateDir(env = process.env) {
  if (env.UNI_MCP_STATE_DIR) return path.resolve(env.UNI_MCP_STATE_DIR);
  const base = env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  return path.join(base, 'uni-mcp');
}

export function socketPath(env = process.env) {
  if (env.UNI_MCP_SOCKET) return path.resolve(env.UNI_MCP_SOCKET);
  if (process.platform === 'win32') return '\\\\.\\pipe\\uni-mcp-bridge';
  return path.join(stateDir(env), 'bridge.sock');
}

export function ensurePrivateDir(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (process.platform !== 'win32') {
    try { fs.chmodSync(dir, 0o700); } catch { /* ignore */ }
  }
}

/** Encode one Chrome Native Messaging frame (uint32 LE length + UTF-8 JSON). */
export function encodeNativeMessage(obj) {
  const payload = Buffer.from(JSON.stringify(obj), 'utf8');
  if (payload.length > MAX_NATIVE_MESSAGE_BYTES) {
    throw new Error(`Native message exceeds limit (${payload.length} bytes)`);
  }
  const header = Buffer.allocUnsafe(4);
  header.writeUInt32LE(payload.length, 0);
  return Buffer.concat([header, payload]);
}

/** Incremental decoder for Chrome Native Messaging binary stream. */
export function createNativeDecoder(onMessage, onError = () => {}) {
  let buf = Buffer.alloc(0);
  return (chunk) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : Buffer.from(chunk);
    while (buf.length >= 4) {
      const len = buf.readUInt32LE(0);
      if (len === 0 || len > 10 * 1024 * 1024) {
        buf = Buffer.alloc(0);
        onError(new Error(`Invalid native message length: ${len}`));
        return;
      }
      if (buf.length < 4 + len) return;
      const body = buf.subarray(4, 4 + len).toString('utf8');
      buf = buf.subarray(4 + len);
      try {
        onMessage(JSON.parse(body));
      } catch (err) {
        onError(err);
      }
    }
  };
}

/** Incremental newline-delimited JSON decoder for Unix sockets / stdio. */
export function createLineDecoder(onMessage, onError = () => {}) {
  let rest = '';
  return (chunk) => {
    rest += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    let nl;
    while ((nl = rest.indexOf('\n')) !== -1) {
      const line = rest.slice(0, nl).trim();
      rest = rest.slice(nl + 1);
      if (!line) continue;
      try {
        onMessage(JSON.parse(line));
      } catch (err) {
        onError(err);
      }
    }
  };
}
