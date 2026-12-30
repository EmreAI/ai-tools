import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomBytes, webcrypto } from 'node:crypto';
import { download } from '../host/download.mjs';
import { listFiles, openFile, readFileChunk, closeFile } from '../extension/files.mjs';
import { encodeNativeMessage } from '../host/protocol.mjs';

test('Moodle resources stream to disk with bounded frames, no overwrites or HTML', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'uni-files-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  globalThis.crypto ??= webcrypto;
  const base = 'https://moodle.example.org';
  const data = randomBytes(1350000);
  const url = base + '/pluginfile.php/10/mod_resource/content/1/Notes.pdf';
  t.mock.method(globalThis, 'fetch', async input => {
    const id = new URL(input).searchParams.get('id');
    const page = id === '2';
    const body = page ? '<a href="' + url + '">Open</a>' : data;
    const r = new Response(body, { headers: { 'Content-Type': page || id === '3' ? 'text/html' : 'application/pdf' } });
    Object.defineProperty(r, 'url', { value: page ? String(input) : id === '4' ? url.replace(base, 'https://other.example') : url });
    return r;
  });
  const bridge = async (action, p) => {
    if (action === 'moodle.course_contents') return {
      url: base + '/course/view.php?id=7',
      items: [1,2,3,4].map(id => ({ url: base + '/mod/resource/view.php?id=' + id })),
    };
    if (action === 'moodle.file_open') return openFile(base, p.id);
    if (action === 'moodle.file_close') return closeFile(p.token);
    if (action === 'moodle.file_read') {
      const result = await readFileChunk(p.token);
      encodeNativeMessage({ result });
      return result;
    }
    throw Error('Unexpected request');
  };
  const run = opts => download(bridge, { course_id: 7, ...opts }, home);
  await assert.rejects(run({ resource_ids: [99] }));
  await assert.rejects(run({}));
  const { files, saved } = await run({ all: true });
  assert.equal(saved, 2);
  for (const f of files.slice(0, 2)) assert.deepEqual(await fs.readFile(f.path), data);
  for (const f of files.slice(2)) assert.ok(f.error);
  await fs.writeFile(files[0].path, 'existing');
  assert.ok((await run({ resource_ids: [1] })).files[0].skipped);
  assert.equal(await fs.readFile(files[0].path, 'utf8'), 'existing');
  assert.equal((await fs.readdir(path.dirname(files[0].path))).length, 2);
  await assert.rejects(download(async (a,p) => {
    if (a === 'moodle.course_contents') throw Error('offline');
    return bridge(a,p);
  }, {course_id:7, all:true}, home));
});

test('nested folders preserve names and exclude submissions, feedback and external files', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'uni-groups-'));
  t.after(() => fs.rm(home, { recursive: true, force: true }));
  globalThis.crypto ??= webcrypto;
  const base = 'https://moodle.example.org';
  const root = base + '/pluginfile.php/123/';
  const links = {
    folder: ['mod_folder/content/0/Week%201/A/Notes.pdf', 'mod_folder/content/0/Week%201/B/Notes.pdf',
      'mod_folder/content/0/Week%201/A/Notes.pdf', 'mod_folder/content/0/a%2Fb/escape.pdf'],
    assign: ['mod_assign/introattachment/0/Brief.pdf', 'assignsubmission_file/submission_files/3/private.pdf',
      'assignfeedback_file/feedback_files/3/private.pdf', 'mod_assign/feedback/3/private.pdf'],
  };
  t.mock.method(globalThis, 'fetch', async url => {
    const type = new URL(url).pathname.split('/')[2];
    const html = links[type]?.map(s => '<a href="' + root + s + '">File</a>').join('');
    const body = html ? html + '<a href="https://other.example/pluginfile.php/1/mod_folder/content/0/X.pdf">X</a>' : Buffer.from('%PDF');
    const r = new Response(body);
    Object.defineProperty(r, 'url', { value: url });
    return r;
  });
  const bridge = async (action, p) => {
    if (action === 'moodle.course_contents') return { url: base, items: ['folder','assign'].map((type, i) =>
      ({ url: base + '/mod/' + type + '/view.php?id=' + (i + 1) })) };
    if (action === 'moodle.file_list') return listFiles(base, p.id, p.type);
    if (action === 'moodle.file_open') return openFile(base, p.id, p.listing, p.index);
    if (action === 'moodle.file_close') return closeFile(p.token);
    if (action === 'moodle.file_read') return readFileChunk(p.token);
    throw Error('Unexpected request');
  };
  const result = await download(bridge, { course_id: 7, all: true }, home);
  assert.equal(result.saved, 3);
  assert.deepEqual(result.files.map(f => path.relative(path.join(home,'Downloads/Moodle/Course-7'), f.path)),
    ['Folder-1/Week 1/A/Notes.pdf','Folder-1/Week 1/B/Notes.pdf','Assignment-2/Brief.pdf']);
  const group = await listFiles(base, 1, 'folder');
  await assert.rejects(openFile(base, 2, group.listing, 0));
  links.folder = Array.from({length:51}, (_,i) => 'mod_folder/content/0/Slides/' + i + '.pdf');
  const first = await download(bridge, { course_id: 7, resource_ids: [1] }, home);
  assert.equal(first.saved, 50);
  assert.equal(first.next_offset, 50);
  const last = await download(bridge, { course_id: 7, resource_ids: [1], offset: first.next_offset }, home);
  assert.equal(last.saved, 1);
  assert.equal(last.next_offset, undefined);
});
