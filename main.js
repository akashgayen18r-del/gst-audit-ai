// GST Audit with AI - desktop shell (Electron main process).
// The audit app itself is app/index.html; this file opens the window,
// keeps the Claude API key on this computer and makes the API calls.
const { app, BrowserWindow, ipcMain, dialog, safeStorage, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const AnthropicMod = require('@anthropic-ai/sdk');
const Anthropic = AnthropicMod.default || AnthropicMod.Anthropic || AnthropicMod;

const MODEL = 'claude-opus-5-5';
const keyFile = () => path.join(app.getPath('userData'), 'anthropic-key.bin');

function readKey() {
  try {
    const buf = fs.readFileSync(keyFile());
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8');
  } catch { return ''; }
}
function makeClient() {
  const key = readKey();
  return key ? new Anthropic({ apiKey: key }) : new Anthropic(); // falls back to ANTHROPIC_API_KEY or an `ant auth login` profile
}
function mapError(err) {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError)
    return { code: 'no_key', message: 'The Claude API key is missing or not valid. Add it in Data → AI settings.' };
  if (err instanceof Anthropic.RateLimitError) return { code: 'rate_limited', message: 'Claude is rate-limited. Try again in a minute.' };
  if (err instanceof Anthropic.APIConnectionError) return { code: 'offline', message: 'Could not reach Claude. Check the internet connection.' };
  if (err instanceof Anthropic.APIError) return { code: 'api_error', message: `Claude API error ${err.status ?? ''}: ${err.message}` };
  const msg = String(err?.message || err);
  if (!readKey() && !process.env.ANTHROPIC_API_KEY) return { code: 'no_key', message: 'No Claude API key yet. Add it in Data → AI settings.' };
  return { code: 'error', message: msg };
}

async function runOnce(client, params, onText) {
  const stream = params.betas ? client.beta.messages.stream(params) : client.messages.stream(params);
  let text = '';
  for await (const ev of stream) {
    if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') {
      text += ev.delta.text;
      if (onText) onText(text);
    }
  }
  return stream.finalMessage();
}

ipcMain.handle('ai:status', () => ({
  stored: !!readKey(),
  env: !!process.env.ANTHROPIC_API_KEY,
  encrypted: safeStorage.isEncryptionAvailable(),
  model: MODEL,
}));

ipcMain.handle('ai:setKey', (_e, key) => {
  key = String(key || '').trim();
  if (!/^sk-ant-[\w-]{20,}$/.test(key)) return { ok: false, error: 'That does not look like an Anthropic API key. It starts with sk-ant-.' };
  const data = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(key) : Buffer.from(key, 'utf8');
  fs.writeFileSync(keyFile(), data, { mode: 0o600 });
  return { ok: true };
});

ipcMain.handle('ai:clearKey', () => { try { fs.unlinkSync(keyFile()); } catch {} return { ok: true }; });

ipcMain.handle('ai:test', async () => {
  try { await makeClient().models.retrieve(MODEL); return { ok: true }; }
  catch (err) { return { ok: false, ...mapError(err) }; }
});

ipcMain.handle('ai:run', async (e, { id, prompt, images, stream }) => {
  const content = [
    ...(images || []).map((im) => ({ type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } })),
    { type: 'text', text: String(prompt || '') },
  ];
  const base = { model: MODEL, max_tokens: 32000, output_config: { effort: 'medium' }, messages: [{ role: 'user', content }] };
  const onText = stream ? (t) => { if (!e.sender.isDestroyed()) e.sender.send('ai:delta', { id, text: t }); } : null;
  let client;
  try { client = makeClient(); } catch (err) { return { error: mapError(err) }; }
  try {
    let msg;
    try {
      // Server-side fallback: if Claude Opus 5.5 declines, the API retries on a fallback model in the same call.
      msg = await runOnce(client, { ...base, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, onText);
    } catch (err) {
      if (!(err instanceof Anthropic.BadRequestError)) throw err;
      msg = await runOnce(client, base, onText); // retry without the beta if this account does not accept it
    }
    if (msg.stop_reason === 'refusal') return { error: { code: 'refused', message: 'Claude declined this request.' } };
    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return { text, truncated: msg.stop_reason === 'max_tokens' };
  } catch (err) {
    return { error: mapError(err) };
  }
});

ipcMain.handle('file:save', async (e, { filename, data }) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const ext = path.extname(filename).slice(1) || 'xlsx';
  const r = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('documents'), filename),
    filters: [{ name: ext === 'xlsx' ? 'Excel workbook' : ext.toUpperCase(), extensions: [ext] }],
  });
  if (r.canceled || !r.filePath) return { code: 'declined' };
  fs.writeFileSync(r.filePath, Buffer.from(new Uint8Array(data)));
  shell.showItemInFolder(r.filePath);
  return { ok: true, path: r.filePath };
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1360, height: 900, minWidth: 380, minHeight: 500,
    title: 'GST Audit with AI', backgroundColor: '#0a2540',
    icon: path.join(__dirname, 'app', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (ev, url) => { if (!url.startsWith('file://')) { ev.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
}

const template = [
  ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
  { role: 'fileMenu' }, { role: 'editMenu' },
  { label: 'View', submenu: [{ role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
  { role: 'windowMenu' },
];

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
