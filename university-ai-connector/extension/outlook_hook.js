// Runs in MAIN world on Outlook Web pages (read-only).
// Passively observes Outlook's own in-memory request headers so the extension
// service worker can make read-only requests without storing tokens on disk.
(() => {
  if (window.__uniAiConnectorHooked) return;
  window.__uniAiConnectorHooked = true;

  const state = {
    owaBearer: '',
    substrateBearer: '',
    anchorMailbox: '',
    tenantId: '',
    sessionId: '',
    canary: '',
  };

  function getHeader(headersInit, name) {
    if (!headersInit) return '';
    if (headersInit instanceof Headers) return headersInit.get(name) || '';
    if (Array.isArray(headersInit)) {
      const hit = headersInit.find(([k]) => String(k).toLowerCase() === name);
      return hit ? String(hit[1]) : '';
    }
    if (typeof headersInit === 'object') {
      for (const [k, v] of Object.entries(headersInit)) {
        if (k.toLowerCase() === name) return String(v);
      }
    }
    return '';
  }

  function captureHeaders(urlStr, headersInit) {
    if (!urlStr || typeof urlStr !== 'string') return;
    let url;
    try { url = new URL(urlStr, location.origin); } catch { return; }
    const host = url.hostname.toLowerCase();
    const isOwa = host.endsWith('outlook.office.com') || host.endsWith('outlook.office365.com') || host.endsWith('outlook.cloud.microsoft');
    const isSubstrate = host.endsWith('substrate.office.com');
    if (!isOwa && !isSubstrate) return;

    const auth = getHeader(headersInit, 'authorization');
    if (auth && auth.toLowerCase().startsWith('bearer ')) {
      if (isSubstrate) state.substrateBearer = auth;
      else if (isOwa) state.owaBearer = auth;
    }
    const anchor = getHeader(headersInit, 'x-anchormailbox');
    if (anchor) state.anchorMailbox = anchor;
    const tenantId = getHeader(headersInit, 'x-tenantid');
    if (tenantId) state.tenantId = tenantId;
    const sessionId = getHeader(headersInit, 'x-owa-sessionid');
    if (sessionId) state.sessionId = sessionId;
    const canary = getHeader(headersInit, 'x-owa-canary');
    if (canary) state.canary = canary;
  }

  const origFetch = window.fetch;
  window.fetch = function wrappedFetch(input, init) {
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      captureHeaders(url, init && init.headers);
      if (input instanceof Request) captureHeaders(input.url, input.headers);
    } catch { /* never interfere with Outlook */ }
    return origFetch.apply(this, arguments);
  };

  const origOpen = XMLHttpRequest.prototype.open;
  const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function wrappedOpen(method, url) {
    this.__uniAiUrl = typeof url === 'string' ? url : '';
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.setRequestHeader = function wrappedSetHeader(name, value) {
    try {
      if (this.__uniAiUrl) captureHeaders(this.__uniAiUrl, [[name, value]]);
    } catch { /* ignore */ }
    return origSetHeader.apply(this, arguments);
  };

  function getCookie(name) {
    const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
    return m ? decodeURIComponent(m[1]) : '';
  }

  Object.defineProperty(window, '__uniMcpOutlook', {
    configurable: false,
    enumerable: false,
    value: {
      snapshotAuth() {
        return {
          origin: location.origin,
          account: state.anchorMailbox || '',
          tenantId: state.tenantId || '',
          sessionId: state.sessionId || '',
          canary: state.canary || getCookie('X-OWA-CANARY'),
          owaBearer: state.owaBearer || '',
          substrateBearer: state.substrateBearer || '',
          capturedAt: Date.now(),
        };
      },
    },
  });
})();
