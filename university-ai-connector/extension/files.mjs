// Download Moodle course materials. No caller-supplied URLs or browser download permissions.
const streams = new Map();
const limit = 100 * 1024 * 1024;

function fileURL(value, base) {
  const u = new URL(value, base);
  if (u.origin !== base || !/^\/pluginfile\.php\/\d+\/mod_resource\/content\//.test(u.pathname)) return null;
  u.search = '?forcedownload=1';
  u.hash = '';
  return u;
}

// Only hand out short-lived references to instructor files linked from a module.
const listings = new Map();
export async function listFiles(base, id, type) {
  if (!Number.isSafeInteger(id) || id < 1 || !['folder', 'assign'].includes(type))
    throw Error('Invalid Moodle module');
  const page = base + '/mod/' + type + '/view.php?id=' + id;
  const r = await fetch(page, { credentials: 'include', redirect: 'manual', signal: AbortSignal.timeout(25000) });
  if (!r.ok || new URL(r.url).pathname !== '/mod/' + type + '/view.php')
    throw Error('Cannot open Moodle module. Check sign-in and access.');
  const html = await r.text();
  const links = new Map();
  for (const match of html.matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"']*pluginfile\.php\/[^"']+)["']/gi)) {
    let u, parts;
    try {
      u = new URL(match[1].replace(/&amp;/g, '&'), page);
      if (u.origin !== base || u.username || u.password) continue;
      const m = u.pathname.match(/^\/pluginfile\.php\/\d+\/mod_(folder|assign)\/([^/]+)\/(?:\d+\/)?(.+)$/);
      if (!m || m[1] !== type) continue;
      if (type === 'folder' ? m[2] !== 'content' : !['introattachment','intro','activityattachment'].includes(m[2])) continue;
      parts = m[3].split('/').map(decodeURIComponent);
      if (parts.some(x => !x || /^\.+$/.test(x) || /[\\/\x00-\x1f]/.test(x))) continue;
    } catch { continue; }
    u.search = '?forcedownload=1';
    u.hash = '';
    links.set(u.href, { url: u.href, parts });
  }
  const listing = crypto.randomUUID();
  const entries = [...links.values()];
  listings.set(listing, { base, id, entries });
  setTimeout(() => listings.delete(listing), 300000).unref?.();
  return { listing, count: entries.length };
}

export async function openFile(base, id, listing, index) {
  if (!Number.isSafeInteger(id) || id < 1) throw Error('Invalid Moodle resource ID');
  if (streams.size >= 4) throw Error('Too many active downloads');
  const opts = { credentials: 'include', signal: AbortSignal.timeout(180000) };
  let entry;
  if (listing !== undefined) {
    const group = listings.get(listing);
    if (!group || group.base !== base || group.id !== id || !Number.isInteger(index) || !group.entries[index])
      throw Error('Invalid or expired Moodle file listing');
    entry = group.entries[index];
  }
  let r = entry ? await fetch(entry.url, { ...opts, redirect: 'manual' })
                : await fetch(base + '/mod/resource/view.php?id=' + id + '&redirect=1', opts);
  if (r.ok && new URL(r.url).origin === base && new URL(r.url).pathname === '/mod/resource/view.php'
      && /text\/html/i.test(r.headers.get('content-type'))) {
    // Embedded resources have a viewer page instead of an HTTP redirect.
    const html = await r.text();
    let target;
    for (const m of html.matchAll(/(?:href|src|data)=["']([^"']*pluginfile\.php\/[^"']+)["']/gi)) {
      target = fileURL(m[1], base);
      if (target) break;
    }
    if (!target) throw Error('No downloadable file found on the resource page');
    r = await fetch(target, opts);
  }
  const u = entry ? (r.url === entry.url && new URL(r.url)) : fileURL(r.url, base);
  if (!r.ok || !u || !r.body || /html|javascript|svg/i.test(r.headers.get('content-type'))
      || Number(r.headers.get('content-length')) > limit) {
    await r.body?.cancel();
    throw Error('Expected a Moodle file up to 100 MiB. Check sign-in and resource type.');
  }
  const name = decodeURIComponent(u.pathname.split('/').pop());
  const token = crypto.randomUUID();
  const timer = setTimeout(() => closeFile(token), 180000);
  streams.set(token, { reader: r.body.getReader(), timer, bytes: 0 });
  return { token, name, folders: entry?.parts.slice(0, -1) };
}

export async function closeFile(token) {
  const s = streams.get(token);
  if (!s) return;
  streams.delete(token);
  clearTimeout(s.timer);
  await s.reader.cancel().catch(() => {});
}

export async function readFileChunk(token) {
  const s = streams.get(token);
  if (!s) throw Error('Download expired');
  try {
    const { value, done } = s.rest ? { value: s.rest } : await s.reader.read();
    if (done) {
      await closeFile(token);
      return { done: true, bytes: s.bytes };
    }
    // Leave room for base64 and JSON within the native messaging frame.
    const chunk = value.subarray(0, 384 * 1024);
    s.rest = value.length > chunk.length ? value.subarray(chunk.length) : null;
    s.bytes += chunk.length;
    if (s.bytes > limit) throw Error('File exceeds 100 MiB');
    let raw = '';
    for (let i = 0; i < chunk.length; i += 8192) raw += String.fromCharCode(...chunk.subarray(i, i + 8192));
    return { data: btoa(raw) };
  } catch (e) {
    await closeFile(token);
    throw e;
  }
}
