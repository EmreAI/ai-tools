import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

async function directory(parent, name) {
  const dir = path.join(parent, name);
  await fs.mkdir(dir, { mode: 0o700 }).catch(e => { if (e.code !== 'EEXIST') throw e; });
  if (!(await fs.lstat(dir)).isDirectory()) throw Error('Download directory must not be a symlink');
  return dir;
}

async function save(bridge, dir, id, type, listing, index) {
  const { token, name, folders } = await bridge('moodle.file_open', { id, listing, index });
  const temp = path.join(dir, '.' + randomUUID() + '.part');
  let file;
  try {
    const safe = name.replace(/[^\p{L}\p{N} ._()-]/gu, '_').replace(/^[. ]+/, '');
    if (!/\.(pdf|docx?|pptx?|xlsx?|csv|txt|zip|png|jpe?g|webp|mp[34]|ipynb|r|py|json|sav|dta|odt|ods|odp)$/i.test(safe))
      throw Error('Unsupported file extension');
    if (listing) {
      dir = await directory(dir, (type === 'folder' ? 'Folder-' : 'Assignment-') + id);
      for (const part of folders || []) {
        if (!part || /^\.+$/.test(part) || /[\\/\x00-\x1f]/.test(part)) throw Error('Invalid folder name');
        dir = await directory(dir, part);
      }
    }
    const target = path.join(dir, listing ? safe : id + '-' + safe);
    const existing = await fs.lstat(target).catch(e => {
      if (e.code !== 'ENOENT') throw e;
    });
    if (existing) return { id, skipped: 'File already exists', path: target };
    file = await fs.open(temp, 'wx', 0o600);
    let bytes = 0;
    for (;;) {
      const chunk = await bridge('moodle.file_read', { token });
      if (chunk.done) {
        if (!bytes || bytes !== chunk.bytes) throw Error('Incomplete file');
        break;
      }
      const data = Buffer.from(chunk.data, 'base64');
      bytes += data.length;
      if (!data.length || bytes > 100 * 1024 * 1024) throw Error('Invalid file size');
      await file.writeFile(data);
    }
    await file.close();
    try { await fs.link(temp, target); }
    catch (e) {
      if (e.code === 'EEXIST') return { id, skipped: 'File already exists', path: target };
      throw e;
    }
    return { id, path: target, bytes };
  } finally {
    if (file) {
      await file.close().catch(() => {});
      await fs.unlink(temp).catch(() => {});
    }
    await bridge('moodle.file_close', { token }).catch(() => {});
  }
}

export async function download(bridge, { course_id, resource_ids, all, offset = 0 }, home = os.homedir()) {
  const valid = n => Number.isSafeInteger(n) && n > 0;
  if (!valid(course_id) || !(all === true ? resource_ids === undefined :
      Array.isArray(resource_ids) && resource_ids.length && resource_ids.every(valid)))
    throw Error('Provide course_id and either resource_ids or all=true');
  const course = await bridge('moodle.course_contents', { course_id });
  if (!Number.isSafeInteger(offset) || offset < 0) throw Error('Invalid offset');
  const ids = new Map();
  for (const item of course.items) {
    const u = new URL(item.url, course.url);
    const id = Number(u.searchParams.get('id'));
    const type = u.pathname.match(/^\/mod\/(resource|folder|assign)\/view\.php$/)?.[1];
    if (u.origin === new URL(course.url).origin && type && valid(id)) ids.set(id, type);
  }
  const selected = all === true ? [...ids.keys()] : [...new Set(resource_ids)];
  if (selected.some(id => !ids.has(id))) throw Error('Select files, folders or assignments from this course only');
  if (!selected.length) throw Error('No visible Moodle materials found');
  if (!all && selected.length > 50) throw Error('Select up to 50 resource IDs at a time');
  let dir = home;
  for (const name of ['Downloads', 'Moodle', 'Course-' + course_id]) dir = await directory(dir, name);
  const files = [];
  let position = 0;
  for (const id of selected) {
    const type = ids.get(id);
    let group;
    try {
      group = type === 'resource' ? { count: 1 } : await bridge('moodle.file_list', { id, type });
    } catch (e) {
      files.push({ id, error: e.message });
      continue;
    }
    if (!group.count) files.push({ id, skipped: 'No linked course files' });
    for (let index = 0; index < group.count; index++) {
      if (position < offset) { position++; continue; }
      if (position - offset >= 50) return { saved: files.filter(f => f.bytes).length, files, next_offset: position };
      position++;
      try { files.push(await save(bridge, dir, id, type, group.listing, index)); }
      catch (e) { files.push({ id, index, error: e.message }); }
    }
  }
  return { saved: files.filter(f => f.bytes).length, files };
}
