const $ = (id) => document.getElementById(id);

function renderStatus(id, isConnected, signInUrl = null) {
  const container = $(id);
  container.textContent = '';

  const badge = document.createElement('span');
  badge.className = `badge ${isConnected ? 'ok' : 'no'}`;
  const dot = document.createElement('span');
  dot.className = 'dot';
  badge.appendChild(dot);
  badge.appendChild(document.createTextNode(isConnected ? 'Connected' : 'Not connected'));
  container.appendChild(badge);

  if (!isConnected && signInUrl) {
    const link = document.createElement('a');
    link.className = 'signin';
    link.href = signInUrl;
    link.textContent = 'Please sign in';
    link.addEventListener('click', (e) => {
      e.preventDefault();
      chrome.tabs.create({ url: signInUrl });
    });
    container.appendChild(link);
  }
}

async function refresh() {
  const stored = await chrome.storage.local.get({ moodleUrl: 'https://moodle.novasbe.pt' });
  const moodleUrl = stored.moodleUrl || 'https://moodle.novasbe.pt';
  $('moodleUrl').value = moodleUrl;

  const st = await chrome.runtime.sendMessage({ type: 'popup_status' }).catch(() => null);
  if (!st || !st.ok) {
    renderStatus('mcp', false);
    renderStatus('outlook', false, 'https://outlook.office.com/mail/');
    renderStatus('moodle', false, moodleUrl);
    return;
  }

  renderStatus('mcp', Boolean(st.native_connected));
  renderStatus('outlook', Boolean(st.outlook?.connected), st.outlook?.sign_in_url || 'https://outlook.office.com/mail/');
  renderStatus('moodle', Boolean(st.moodle?.connected), st.moodle?.url || moodleUrl);
}

$('save').addEventListener('click', async () => {
  const raw = $('moodleUrl').value.trim();
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    if (u.protocol !== 'https:') throw new Error('HTTPS required');
    const origin = `${u.protocol}//${u.host}`;
    const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
    if (!granted) {
      $('msg').textContent = 'Permission declined.';
      return;
    }
    await chrome.storage.local.set({ moodleUrl: origin });
    $('msg').textContent = 'Saved.';
    refresh();
  } catch {
    $('msg').textContent = 'Enter a valid HTTPS URL.';
  }
});

$('reconnect').addEventListener('click', async () => {
  $('msg').textContent = 'Reconnecting…';
  await chrome.runtime.sendMessage({ type: 'popup_reconnect' });
  $('msg').textContent = '';
  refresh();
});

refresh();
