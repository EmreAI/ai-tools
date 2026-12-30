import { listFiles, openFile, readFileChunk, closeFile } from './files.mjs';
// MV3 Service Worker for Uni MCP Bridge (Outlook Web + Moodle, strictly read-only).
// Both Moodle and Outlook work WITHOUT keeping tabs permanently open:
// - Moodle uses live browser session cookies directly from the service worker.
// - Outlook caches live OWA/Substrate session headers in RAM only (chrome.storage.session),
//   refreshing via an existing Outlook tab or a brief silent background tab when needed.
const HOST_NAME = 'com.emreai.uni_mcp';
const DEFAULT_MOODLE_URL = 'https://moodle.novasbe.pt';
const OUTLOOK_START_URL = 'https://outlook.office.com/mail/';
const OUTLOOK_PATTERNS = [
  'https://outlook.cloud.microsoft/*',
  'https://outlook.office.com/*',
  'https://outlook.office365.com/*',
];
const WELL_KNOWN_FOLDERS = {
  inbox: 'inbox',
  sent: 'sentitems',
  sentitems: 'sentitems',
  drafts: 'drafts',
  archive: 'archive',
  deleted: 'deleteditems',
  deleteditems: 'deleteditems',
  trash: 'deleteditems',
  junk: 'junkemail',
  junkemail: 'junkemail',
  spam: 'junkemail',
};

let port = null;
let connected = false;
let lastError = '';

// ---------------------------------------------------------------------------
// Native Messaging connection lifecycle (keeps MV3 service worker alive)
// ---------------------------------------------------------------------------
function connectNative() {
  if (port) return;
  try {
    port = chrome.runtime.connectNative(HOST_NAME);
    connected = true;
    lastError = '';
    port.onMessage.addListener(handleNativeMessage);
    port.onDisconnect.addListener(() => {
      lastError = (chrome.runtime.lastError && chrome.runtime.lastError.message) || 'Native host disconnected';
      port = null;
      connected = false;
    });
    port.postMessage({ type: 'hello', version: chrome.runtime.getManifest().version });
  } catch (err) {
    port = null;
    connected = false;
    lastError = err.message || String(err);
  }
}

chrome.runtime.onStartup.addListener(connectNative);
chrome.runtime.onInstalled.addListener(() => {
  connectNative();
  injectExistingOutlookTabs();
});
chrome.alarms.create('uni_mcp_keepalive', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'uni_mcp_keepalive') {
    if (!port) connectNative();
    else {
      try { port.postMessage({ type: 'ping' }); } catch { port = null; connected = false; }
    }
  }
});

connectNative();

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'popup_status') {
    getStatus().then(sendResponse).catch((e) => sendResponse({ ok: false, error: e.message }));
    return true;
  }
  if (msg && msg.type === 'popup_reconnect') {
    if (port) { try { port.disconnect(); } catch {} port = null; connected = false; }
    connectNative();
    setTimeout(() => getStatus().then(sendResponse), 300);
    return true;
  }
});

async function handleNativeMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'ready' || msg.type === 'hello_ack' || msg.type === 'pong') {
    connected = true;
    lastError = '';
    return;
  }
  if (!msg.id || !msg.action) return;
  try {
    const result = await dispatch(msg.action, msg.params || {});
    port?.postMessage({ id: msg.id, ok: true, result });
  } catch (err) {
    port?.postMessage({ id: msg.id, ok: false, error: err?.message || String(err) });
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function stripHtmlSimple(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6])[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[\u200a-\u200f\ufeff\u034f]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/^ +| +$/gm, '')
    .replace(/^(-\s*\n)+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isOutlookHost(urlStr) {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return host.endsWith('outlook.office.com') || host.endsWith('outlook.office365.com') || host.endsWith('outlook.cloud.microsoft');
  } catch {
    return false;
  }
}

function isLoginHost(urlStr) {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return host.includes('login.microsoftonline.com') || host.includes('login.live.com');
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Outlook Web adapter (works WITHOUT a permanent open tab!)
// ---------------------------------------------------------------------------
async function findOutlookTab() {
  const tabs = await chrome.tabs.query({ url: OUTLOOK_PATTERNS });
  const mailTabs = tabs.filter((t) => t.url && t.url.includes('/mail'));
  return mailTabs[0] || tabs[0] || null;
}

async function injectExistingOutlookTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: OUTLOOK_PATTERNS });
    for (const tab of tabs) {
      if (!tab.id) continue;
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: 'MAIN',
        files: ['outlook_hook.js'],
      }).catch(() => {});
    }
  } catch { /* ignore */ }
}

async function readCachedOutlookAuth() {
  try {
    const data = await chrome.storage.session.get('outlookAuth');
    return data.outlookAuth || null;
  } catch {
    return null;
  }
}

async function saveCachedOutlookAuth(auth) {
  try {
    await chrome.storage.session.set({ outlookAuth: auth });
  } catch { /* ignore */ }
}

async function captureAuthFromTab(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    files: ['outlook_hook.js'],
  });
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: () => (window.__uniMcpOutlook ? window.__uniMcpOutlook.snapshotAuth() : null),
  });
  return result;
}

async function bootstrapOutlookAuth({ forceRefresh = false } = {}) {
  if (!forceRefresh) {
    const cached = await readCachedOutlookAuth();
    if (cached && cached.origin && (cached.canary || cached.owaBearer)) {
      return cached;
    }
  }

  // 1. Reuse an already-open Outlook tab if present
  const existing = await findOutlookTab();
  if (existing && existing.id) {
    const auth = await captureAuthFromTab(existing.id);
    if (auth && auth.origin && (auth.canary || auth.owaBearer)) {
      await saveCachedOutlookAuth(auth);
      return auth;
    }
  }

  // 2. Otherwise silently open a temporary background tab to leverage existing Microsoft SSO
  const tab = await chrome.tabs.create({ url: OUTLOOK_START_URL, active: false });
  const tabId = tab.id;
  try {
    const deadline = Date.now() + 18_000;
    let sawLoginSince = 0;
    while (Date.now() < deadline) {
      const current = await chrome.tabs.get(tabId);
      const url = current.url || '';
      if (isLoginHost(url)) {
        if (!sawLoginSince) sawLoginSince = Date.now();
        if (Date.now() - sawLoginSince > 5_000) {
          throw new Error('Outlook requires interactive sign-in / MFA once. Open https://outlook.office.com/mail/ in Chrome and sign in.');
        }
      } else if (isOutlookHost(url) && url.includes('/mail')) {
        try {
          const auth = await captureAuthFromTab(tabId);
          if (auth && auth.origin && (auth.canary || auth.owaBearer)) {
            // Wait briefly so initial inbox/service calls settle and get observed
            await new Promise((r) => setTimeout(r, 2500));
            const auth2 = await captureAuthFromTab(tabId);
            const best = (auth2 && auth2.origin) ? auth2 : auth;
            await saveCachedOutlookAuth(best);
            return best;
          }
        } catch { /* page still bootstrapping */ }
      }
      await new Promise((r) => setTimeout(r, 400));
    }
    throw new Error('Timed out loading Outlook Web in background. Open https://outlook.office.com/mail/ in Chrome and sign in.');
  } finally {
    try { await chrome.tabs.remove(tabId); } catch { /* ignore */ }
  }
}

function formatMailbox(mb) {
  if (!mb || typeof mb !== 'object') return '';
  const name = (mb.Name || mb.name || '').trim();
  const email = (mb.EmailAddress || mb.address || '').trim();
  if (name && email && name.toLowerCase() !== email.toLowerCase()) return `${name} <${email}>`;
  return email || name;
}

function normSummary(item) {
  const sender = (item.From && item.From.Mailbox) || (item.Sender && item.Sender.Mailbox) || null;
  return {
    id: (item.ItemId && item.ItemId.Id) || '',
    conversation_id: (item.ConversationId && item.ConversationId.Id) || '',
    subject: item.Subject || '(no subject)',
    from: formatMailbox(sender),
    received: item.DateTimeReceived || item.DateTimeSent || '',
    unread: item.IsRead === false,
    has_attachments: Boolean(item.HasAttachments),
    preview: (item.Preview || '').trim(),
  };
}

function normFull(item, { include_html = false, max_chars = 0 } = {}) {
  const summary = normSummary(item);
  const bodyObj = item.Body || {};
  const rawBody = bodyObj.Value || '';
  const isHtml = String(bodyObj.BodyType || '').toLowerCase() === 'html';
  let body = isHtml ? stripHtmlSimple(rawBody) : rawBody.trim();
  let truncated = false;
  if (max_chars && body.length > max_chars) {
    body = body.slice(0, max_chars) + '\n…[truncated]';
    truncated = true;
  }
  const out = {
    ...summary,
    to: (item.ToRecipients || []).map(formatMailbox).filter(Boolean),
    cc: (item.CcRecipients || []).map(formatMailbox).filter(Boolean),
    body,
    truncated: truncated || undefined,
    attachments: (item.Attachments || []).map((a) => ({
      id: (a.AttachmentId && a.AttachmentId.Id) || '',
      name: a.Name || '',
      content_type: a.ContentType || '',
      size: a.Size ?? null,
      is_inline: Boolean(a.IsInline),
    })),
  };
  if (include_html) out.html = rawBody;
  return out;
}

function folderRef(folder) {
  const key = (folder || 'inbox').trim();
  const lower = key.toLowerCase();
  if (WELL_KNOWN_FOLDERS[lower]) {
    return { '__type': 'DistinguishedFolderId:#Exchange', Id: WELL_KNOWN_FOLDERS[lower] };
  }
  return { '__type': 'FolderId:#Exchange', Id: key };
}

function owaHeader() {
  return {
    '__type': 'JsonRequestHeaders:#Exchange',
    RequestServerVersion: 'V2018_01_08',
    TimeZoneContext: {
      '__type': 'TimeZoneContext:#Exchange',
      TimeZoneDefinition: {
        '__type': 'TimeZoneDefinitionType:#Exchange',
        Id: 'GMT Standard Time',
      },
    },
  };
}

let _reqSeq = 1;

async function owaCallDirect(action, payload) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const auth = await bootstrapOutlookAuth({ forceRefresh: attempt === 1 });
    const serialized = JSON.stringify(payload);
    const makeHeaders = (inHeader) => {
      const h = {
        Accept: 'application/json',
        'Content-Type': 'application/json; charset=utf-8',
        Action: action,
        Prefer: 'IdType="ImmutableId"',
        'X-Req-Source': 'Mail',
        'X-OWA-ActionSource': 'Mail',
        'X-OWA-SessionId': auth.sessionId || crypto.randomUUID(),
        'X-OWA-CorrelationId': crypto.randomUUID(),
      };
      if (inHeader) h['X-OWA-UrlPostData'] = encodeURIComponent(serialized);
      if (auth.canary) h['X-OWA-CANARY'] = auth.canary;
      if (auth.owaBearer) h['Authorization'] = auth.owaBearer;
      if (auth.account) h['X-AnchorMailbox'] = auth.account;
      if (auth.tenantId) h['X-TenantId'] = auth.tenantId;
      return h;
    };

    const url = `${auth.origin}/owa/service.svc?action=${encodeURIComponent(action)}&app=Mail&n=${_reqSeq++}`;
    let res = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      redirect: 'manual',
      headers: makeHeaders(true),
      body: '',
    });

    // Only retry in body if header was rejected as too large (431)
    if (res.status === 431) {
      res = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        redirect: 'manual',
        headers: makeHeaders(false),
        body: serialized,
      });
    }

    if (res.status === 401 || res.status === 440 || res.type === 'opaqueredirect') {
      await chrome.storage.session.remove('outlookAuth').catch(() => {});
      if (attempt === 0) continue;
      throw new Error('Outlook session expired. Open https://outlook.office.com/mail/ in Chrome and sign in.');
    }

    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* ignore */ }
    if (!res.ok || !json) {
      throw new Error(`OWA ${action} failed (HTTP ${res.status}): ${text.slice(0, 300)}`);
    }
    return json;
  }
  throw new Error(`OWA ${action} did not complete.`);
}

async function substrateSearchDirect(query, { limit = 25, offset = 0 } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const auth = await bootstrapOutlookAuth({ forceRefresh: attempt === 1 });
    const bearer = auth.substrateBearer || auth.owaBearer;
    if (!bearer) return null;
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: bearer,
    };
    if (auth.account) headers['X-AnchorMailbox'] = auth.account;
    if (auth.tenantId) headers['X-TenantId'] = auth.tenantId;
    const body = {
      Cvid: crypto.randomUUID(),
      Scenario: { Name: 'owa.react' },
      TimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      EntityRequests: [
        {
          EntityType: 'Message',
          ContentSources: ['Exchange'],
          Query: { QueryString: query },
          From: Math.max(0, Number(offset) || 0),
          Size: Math.max(1, Math.min(Number(limit) || 25, 100)),
          EnableTopResults: false,
          Sort: [{ Field: 'Time', SortDirection: 'Desc' }],
        },
      ],
    };

    const endpoints = [
      `${auth.origin}/search/api/v2/query`,
      ...(auth.substrateBearer ? ['https://substrate.office.com/search/api/v2/query'] : []),
    ];
    for (const ep of endpoints) {
      const res = await fetch(ep, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(body),
      });
      if (res.status === 401 && attempt === 0) {
        await chrome.storage.session.remove('outlookAuth').catch(() => {});
        break;
      }
      if (!res.ok) continue;
      const data = await res.json();
      const sets = (data.EntitySets || []).flatMap((s) => s.ResultSets || []);
      const results = [];
      for (const rs of sets) {
        for (const r of rs.Results || []) {
          const src = r.Source || {};
          const sender = (src.From && src.From.EmailAddress) || (src.Sender && src.Sender.EmailAddress);
          results.push({
            id: r.Id || src.ItemRestId || src.Id || '',
            conversation_id: (src.ConversationId && src.ConversationId.Id) || (typeof src.ConversationId === 'string' ? src.ConversationId : ''),
            subject: src.Subject || '(no subject)',
            from: formatMailbox(sender),
            received: src.DateTimeReceived || src.DateTimeSent || '',
            unread: src.IsRead === false,
            has_attachments: Boolean(src.HasAttachments),
            preview: stripHtmlSimple(r.HitHighlightedSummary || src.Preview || ''),
          });
        }
      }
      return { backend: 'substrate', query, count: results.length, messages: results };
    }
  }
  return null;
}

async function findItemsDirect({ folder = 'inbox', limit = 25, days = null, unread_only = false, query = '', offset = 0 } = {}) {
  const clamped = Math.max(1, Math.min(Number(limit) || 25, 100));
  const body = {
    '__type': 'FindItemRequest:#Exchange',
    ParentFolderIds: [folderRef(folder)],
    ItemShape: {
      '__type': 'ItemResponseShape:#Exchange',
      BaseShape: 'Default',
    },
    Traversal: 'Shallow',
    Paging: {
      '__type': 'IndexedPageView:#Exchange',
      BasePoint: 'Beginning',
      Offset: Math.max(0, Number(offset) || 0),
      MaxEntriesReturned: clamped,
    },
    SortOrder: [
      {
        '__type': 'SortResults:#Exchange',
        Order: 'Descending',
        Path: { '__type': 'PropertyUri:#Exchange', FieldURI: 'DateTimeReceived' },
      },
    ],
  };
  if (query && query.trim()) {
    delete body.SortOrder;
    body.QueryString = query.trim();
  } else if (unread_only) {
    body.Restriction = {
      '__type': 'RestrictionType:#Exchange',
      Item: {
        '__type': 'IsEqualTo:#Exchange',
        Item: { '__type': 'PropertyUri:#Exchange', FieldURI: 'IsRead' },
        FieldURIOrConstant: {
          '__type': 'FieldURIOrConstantType:#Exchange',
          Item: { '__type': 'Constant:#Exchange', Value: 'false' },
        },
      },
    };
  }
  const data = await owaCallDirect('FindItem', {
    '__type': 'FindItemJsonRequest:#Exchange',
    Header: { '__type': 'JsonRequestHeaders:#Exchange', RequestServerVersion: 'Exchange2016' },
    Body: body,
  });
  const cutoff = days ? Date.now() - Number(days) * 86400_000 : null;
  const out = [];
  for (const msg of (data.Body && data.Body.ResponseMessages && data.Body.ResponseMessages.Items) || []) {
    if (msg.ResponseClass !== 'Success') {
      throw new Error(`FindItem error: ${msg.MessageText || msg.ResponseCode || 'unknown'}`);
    }
    for (const item of (msg.RootFolder && msg.RootFolder.Items) || []) {
      const norm = normSummary(item);
      if (unread_only && !norm.unread) continue;
      if (cutoff && norm.received) {
        const ts = Date.parse(norm.received);
        if (!Number.isNaN(ts) && ts < cutoff) continue;
      }
      out.push(norm);
    }
  }
  return out;
}

async function runOutlook(method, params = {}) {
  if (method === 'folders') {
    const data = await owaCallDirect('FindFolder', {
      '__type': 'FindFolderJsonRequest:#Exchange',
      Header: owaHeader(),
      Body: {
        '__type': 'FindFolderRequest:#Exchange',
        FolderShape: { '__type': 'FolderResponseShape:#Exchange', BaseShape: 'Default' },
        ParentFolderIds: [{ '__type': 'DistinguishedFolderId:#Exchange', Id: 'msgfolderroot' }],
        Traversal: 'Deep',
        Paging: {
          '__type': 'IndexedPageView:#Exchange',
          BasePoint: 'Beginning',
          Offset: 0,
          MaxEntriesReturned: 100,
        },
      },
    });
    const folders = [];
    for (const msg of (data.Body && data.Body.ResponseMessages && data.Body.ResponseMessages.Items) || []) {
      if (msg.ResponseClass !== 'Success') continue;
      for (const f of (msg.RootFolder && msg.RootFolder.Folders) || []) {
        folders.push({
          id: (f.FolderId && f.FolderId.Id) || '',
          name: f.DisplayName || '',
          total: f.TotalCount ?? null,
          unread: f.UnreadCount ?? null,
        });
      }
    }
    return { count: folders.length, folders };
  }

  if (method === 'list') {
    const messages = await findItemsDirect(params);
    return { folder: params.folder || 'inbox', count: messages.length, messages };
  }

  if (method === 'search') {
    const q = (params.query || '').trim();
    if (!q) throw new Error('Search query is required.');
    if (!params.folder) {
      const sub = await substrateSearchDirect(q, params);
      if (sub) return sub;
    }
    const messages = await findItemsDirect({ ...params, query: q, folder: params.folder || 'inbox' });
    return { backend: 'owa', query: q, folder: params.folder || 'inbox', count: messages.length, messages };
  }

  if (method === 'read') {
    const id = (params.id || '').trim();
    if (!id) throw new Error('Message id is required.');
    const data = await owaCallDirect('GetItem', {
      '__type': 'GetItemJsonRequest:#Exchange',
      Header: owaHeader(),
      Body: {
        '__type': 'GetItemRequest:#Exchange',
        ItemShape: {
          '__type': 'ItemResponseShape:#Exchange',
          BaseShape: 'AllProperties',
          BodyType: 'HTML',
        },
        ItemIds: [{ '__type': 'ItemId:#Exchange', Id: id }],
      },
    });
    for (const msg of (data.Body && data.Body.ResponseMessages && data.Body.ResponseMessages.Items) || []) {
      if (msg.ResponseClass !== 'Success') {
        throw new Error(`GetItem error: ${msg.MessageText || msg.ResponseCode || 'not found'}`);
      }
      if (msg.Items && msg.Items[0]) return normFull(msg.Items[0], params);
    }
    throw new Error('Message not found.');
  }

  if (method === 'thread') {
    const convId = (params.conversation_id || '').trim();
    if (!convId) throw new Error('conversation_id is required.');
    const data = await owaCallDirect('GetConversationItems', {
      '__type': 'GetConversationItemsJsonRequest:#Exchange',
      Header: owaHeader(),
      Body: {
        '__type': 'GetConversationItemsRequest:#Exchange',
        ItemShape: {
          '__type': 'ItemResponseShape:#Exchange',
          BaseShape: 'AllProperties',
          BodyType: 'HTML',
        },
        Conversations: [
          {
            '__type': 'ConversationRequestType:#Exchange',
            ConversationId: { '__type': 'ItemId:#Exchange', Id: convId },
          },
        ],
        MaxItemsToReturn: Math.max(1, Math.min(Number(params.limit) || 20, 50)),
        SortOrder: 'TreeOrderAscending',
      },
    });
    const messages = [];
    for (const msg of (data.Body && data.Body.ResponseMessages && data.Body.ResponseMessages.Items) || []) {
      if (msg.ResponseClass !== 'Success') {
        throw new Error(`GetConversationItems error: ${msg.MessageText || msg.ResponseCode || 'not found'}`);
      }
      const conv = msg.Conversation || {};
      for (const node of conv.ConversationNodes || []) {
        for (const item of node.Items || []) messages.push(normFull(item));
      }
    }
    return { conversation_id: convId, count: messages.length, messages };
  }

  throw new Error(`Unknown Outlook method: ${method}`);
}

// ---------------------------------------------------------------------------
// Moodle adapter (uses live browser cookies + Moodle's official web AJAX API)
// ---------------------------------------------------------------------------
async function getMoodleBase(overrideUrl) {
  let raw = (overrideUrl || '').trim();
  if (!raw) {
    const stored = await chrome.storage.local.get({ moodleUrl: DEFAULT_MOODLE_URL });
    raw = stored.moodleUrl || DEFAULT_MOODLE_URL;
  }
  const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
  if (u.protocol !== 'https:') throw new Error('Moodle URL must use HTTPS.');
  return `${u.protocol}//${u.host}`;
}

async function getMoodleSession(base) {
  const res = await fetch(`${base}/my/`, { credentials: 'include', redirect: 'manual' });
  if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
    throw new Error(`Not signed in to Moodle (${base}). Open ${base} in your browser and sign in first.`);
  }
  const html = await res.text();
  const finalUrl = res.url || '';
  if (!res.ok || finalUrl.includes('/login/') || !html.includes('sesskey')) {
    throw new Error(`Not signed in to Moodle (${base}). Open ${base} in your browser and sign in first.`);
  }
  const match = html.match(/"sesskey"\s*:\s*"([^"]+)"/) || html.match(/sesskey=([A-Za-z0-9]+)/);
  if (!match) throw new Error(`Could not extract Moodle sesskey from ${base}.`);
  const uidMatch = html.match(/"userId"\s*:\s*(\d+)/) || html.match(/data-userid="(\d+)"/);
  return { base, sesskey: match[1], userid: uidMatch ? Number(uidMatch[1]) : null };
}

async function moodleAjax(session, methodname, args = {}) {
  const url = `${session.base}/lib/ajax/service.php?sesskey=${encodeURIComponent(session.sesskey)}&info=${encodeURIComponent(methodname)}`;
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([{ index: 0, methodname, args }]),
  });
  if (!res.ok) throw new Error(`Moodle AJAX ${methodname} failed (HTTP ${res.status})`);
  const arr = await res.json();
  const first = Array.isArray(arr) ? arr[0] : null;
  if (!first) throw new Error(`Unexpected Moodle response for ${methodname}`);
  if (first.error) {
    const msg = (first.exception && first.exception.message) || first.error;
    throw new Error(`Moodle ${methodname}: ${msg}`);
  }
  return first.data;
}

async function moodleCourses(params = {}) {
  const base = await getMoodleBase(params.moodle_url);
  const session = await getMoodleSession(base);
  const data = await moodleAjax(session, 'core_course_get_enrolled_courses_by_timeline_classification', {
    offset: 0, limit: 50, classification: params.classification || 'inprogress', sort: 'fullname',
  });
  const courses = (data.courses || []).map((c) => ({
    id: c.id, name: c.fullname || c.shortname, shortname: c.shortname,
    url: c.viewurl || `${base}/course/view.php?id=${c.id}`, progress: c.progress ?? null,
  }));
  return { moodle_url: base, count: courses.length, courses };
}

async function moodleDeadlines(params = {}) {
  const base = await getMoodleBase(params.moodle_url);
  const session = await getMoodleSession(base);
  const now = Math.floor(Date.now() / 1000);
  const days = Math.max(1, Math.min(Number(params.days) || 14, 180));
  const data = await moodleAjax(session, 'core_calendar_get_action_events_by_timesort', {
    limitnum: 50, timesortfrom: now - 86400, timesortto: now + days * 86400,
  });
  const events = (data.events || []).map((e) => ({
    id: e.id, name: e.name, course: e.course ? e.course.fullname : '',
    course_id: e.course ? e.course.id : null,
    due: e.timesort ? new Date(e.timesort * 1000).toISOString() : '',
    overdue: Boolean(e.overdue), url: e.url || '', module: e.modulename || '',
  }));
  return { moodle_url: base, days, count: events.length, deadlines: events };
}

async function moodleNotifications(params = {}) {
  const base = await getMoodleBase(params.moodle_url);
  const session = await getMoodleSession(base);
  if (!session.userid) throw new Error('Could not determine Moodle user id for notifications.');
  const data = await moodleAjax(session, 'message_popup_get_popup_notifications', {
    useridto: session.userid, newestfirst: true,
    limit: Math.max(1, Math.min(Number(params.limit) || 15, 50)), offset: 0,
  });
  const notifications = (data.notifications || []).map((n) => ({
    id: n.id, subject: n.subject || '',
    text: stripHtmlSimple(n.smallmessage || n.fullmessage || ''),
    created: n.timecreated ? new Date(n.timecreated * 1000).toISOString() : '',
    unread: !n.read, url: n.contexturl || '',
  }));
  return { moodle_url: base, count: notifications.length, notifications };
}

async function moodleOverview(params = {}) {
  const base = await getMoodleBase(params.moodle_url);
  const session = await getMoodleSession(base);
  const days = Math.max(1, Math.min(Number(params.days) || 14, 120));
  const now = Math.floor(Date.now() / 1000);

  const [coursesRes, deadlinesRes, notifRes] = await Promise.allSettled([
    moodleAjax(session, 'core_course_get_enrolled_courses_by_timeline_classification', {
      offset: 0, limit: 50, classification: 'inprogress', sort: 'fullname',
    }),
    moodleAjax(session, 'core_calendar_get_action_events_by_timesort', {
      limitnum: 30, timesortfrom: now - 86400, timesortto: now + days * 86400,
    }),
    session.userid
      ? moodleAjax(session, 'message_popup_get_popup_notifications', {
          useridto: session.userid, newestfirst: true, limit: 10, offset: 0,
        })
      : Promise.resolve({ notifications: [] }),
  ]);

  const courses = coursesRes.status === 'fulfilled'
    ? (coursesRes.value.courses || []).map((c) => ({ id: c.id, name: c.fullname, url: c.viewurl }))
    : [];
  const deadlines = deadlinesRes.status === 'fulfilled'
    ? (deadlinesRes.value.events || []).map((e) => ({
        name: e.name, course: e.course ? e.course.fullname : '',
        due: e.timesort ? new Date(e.timesort * 1000).toISOString() : '',
        overdue: Boolean(e.overdue), url: e.url || '',
      }))
    : [];
  const notifications = notifRes.status === 'fulfilled'
    ? (notifRes.value.notifications || []).map((n) => ({
        subject: n.subject || '', text: stripHtmlSimple(n.smallmessage || ''),
        created: n.timecreated ? new Date(n.timecreated * 1000).toISOString() : '',
        unread: !n.read,
      }))
    : [];

  return { moodle_url: base, courses, deadlines, notifications };
}

async function moodleCourseContents(params = {}) {
  const base = await getMoodleBase(params.moodle_url);
  const courseId = Number(params.course_id);
  if (!courseId) throw new Error('course_id is required.');
  const res = await fetch(`${base}/course/view.php?id=${courseId}`, { credentials: 'include', redirect: 'manual' });
  if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
    throw new Error(`Not signed in to Moodle (${base}).`);
  }
  const html = await res.text();
  if (!res.ok || (res.url || '').includes('/login/')) {
    throw new Error(`Not signed in to Moodle (${base}).`);
  }
  const links = [];
  const seen = new Set();
  const re = /<a[^>]+href="(https?:\/\/[^"]*\/mod\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const href = m[1].replace(/&amp;/g, '&');
    const title = stripHtmlSimple(m[2]);
    if (!title || seen.has(href)) continue;
    seen.add(href);
    const modMatch = href.match(/\/mod\/([a-z0-9_]+)\//i);
    let moduleUrl;
    try { moduleUrl = new URL(href); } catch { continue; }
    const resource_id = moduleUrl.origin === base && /^\/mod\/(resource|folder|assign)\/view\.php$/.test(moduleUrl.pathname)
      ? Number(moduleUrl.searchParams.get('id')) || undefined : undefined;
    links.push({ resource_id, type: modMatch ? modMatch[1] : 'activity', title, url: href });
  }
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  return {
    course_id: courseId,
    title: titleMatch ? stripHtmlSimple(titleMatch[1]) : '',
    url: `${base}/course/view.php?id=${courseId}`,
    item_count: links.length,
    items: links,
  };
}

async function moodleReadPage(params = {}) {
  const base = await getMoodleBase(params.moodle_url);
  const target = new URL(params.url || '');
  if (target.origin !== new URL(base).origin) {
    throw new Error(`Refused to fetch external URL outside configured Moodle host (${base}).`);
  }
  const res = await fetch(target.href, { credentials: 'include', redirect: 'manual' });
  if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
    throw new Error(`Not signed in to Moodle (${base}).`);
  }
  const html = await res.text();
  if (!res.ok || (res.url || '').includes('/login/')) {
    throw new Error(`Not signed in to Moodle (${base}).`);
  }
  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) || html.match(/<div[^>]+id="region-main"[^>]*>([\s\S]*?)<\/div>\s*<\/section>/i);
  let text = stripHtmlSimple(mainMatch ? mainMatch[1] : html);
  const maxChars = Math.min(Number(params.max_chars) || 20000, 100000);
  if (text.length > maxChars) text = text.slice(0, maxChars) + '\n…[truncated]';
  return { url: res.url, text };
}

// ---------------------------------------------------------------------------
// Status & router
// ---------------------------------------------------------------------------
async function probeOutlookSession() {
  for (const url of ['https://outlook.cloud.microsoft/mail/', 'https://outlook.office.com/mail/']) {
    try {
      const res = await fetch(url, { credentials: 'include', redirect: 'manual' });
      if (res.ok && res.type !== 'opaqueredirect') return true;
    } catch { /* try next */ }
  }
  return false;
}

async function getStatus() {
  const outlookTab = await findOutlookTab();
  const cached = await readCachedOutlookAuth();
  let outlookConnected = Boolean(outlookTab || (cached && cached.origin));
  if (!outlookConnected) {
    outlookConnected = await probeOutlookSession();
  }
  const outlook = {
    connected: outlookConnected,
    ready: outlookConnected,
    sign_in_url: OUTLOOK_START_URL,
  };

  const base = await getMoodleBase();
  let moodle = { url: base, connected: false, signed_in: false };
  try {
    await getMoodleSession(base);
    moodle = { url: base, connected: true, signed_in: true };
  } catch {
    moodle = { url: base, connected: false, signed_in: false };
  }
  return {
    ok: true,
    extension_version: chrome.runtime.getManifest().version,
    native_connected: connected,
    outlook,
    moodle,
  };
}

async function dispatch(action, params) {
  switch (action) {
    case 'status': return getStatus();
    case 'outlook.folders': return runOutlook('folders', params);
    case 'outlook.list': return runOutlook('list', params);
    case 'outlook.search': return runOutlook('search', params);
    case 'outlook.read': return runOutlook('read', params);
    case 'outlook.thread': return runOutlook('thread', params);
    case 'moodle.overview': return moodleOverview(params);
    case 'moodle.courses': return moodleCourses(params);
    case 'moodle.deadlines': return moodleDeadlines(params);
    case 'moodle.notifications': return moodleNotifications(params);
    case 'moodle.course_contents': return moodleCourseContents(params);
    case 'moodle.file_list': return listFiles(await getMoodleBase(), params.id, params.type);
    case 'moodle.file_open': return openFile(await getMoodleBase(), params.id, params.listing, params.index);
    case 'moodle.file_read': return readFileChunk(params.token);
    case 'moodle.file_close': return closeFile(params.token);
    case 'moodle.read_page': return moodleReadPage(params);
    default: throw new Error(`Unknown action: ${action}`);
  }
}
