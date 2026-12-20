// Helpers for the automated tests: starts a throw-away copy of the website
// (own temporary database + uploads), a fake email server, and a tiny browser-like client.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { SMTPServer } = require('smtp-server');

const root = path.join(__dirname, '..');

function freePort() {
  return new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

/** Fake SMTP server that just remembers every email it receives. */
async function startFakeSmtp() {
  const mails = [];
  const server = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS'],
    onAuth(auth, session, cb) { cb(null, { user: auth.username }); },
    onData(stream, session, cb) {
      let raw = '';
      stream.on('data', (c) => { raw += c; });
      stream.on('end', () => { mails.push({ raw, to: session.envelope.rcptTo.map((r) => r.address) }); cb(); });
    },
  });
  const port = await freePort();
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { mails, port, close: () => new Promise((r) => server.close(r)) };
}

async function startApp(extraEnv = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mbr-test-'));
  const port = await freePort();
  const env = {
    ...process.env, NODE_ENV: 'test', PORT: String(port), DATA_DIR: path.join(tmp, 'data'), UPLOAD_DIR: path.join(tmp, 'uploads'),
    SITE_URL: `http://127.0.0.1:${port}`, FORM_MIN_SECONDS: '0', RATE_LIMIT_MULTIPLIER: '50', SESSION_SECRET: 'x'.repeat(48), ANTHROPIC_API_KEY: '', ...extraEnv,
  };
  const made = spawnSync('node', ['scripts/create-admin.js'], { cwd: root, env: { ...env, ADMIN_NAME: 'Test Owner', ADMIN_EMAIL: 'owner@example.com', ADMIN_PASSWORD: 'OwnerPass12345' }, encoding: 'utf8' });
  if (made.status !== 0) throw new Error(`create-admin failed: ${made.stdout}${made.stderr}`);
  const child = spawn('node', ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i += 1) {
    try { const r = await fetch(`${base}/robots.txt`); if (r.ok) break; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  return { base, tmp, env, getLog: () => log, stop: () => { child.kill(); fs.rmSync(tmp, { recursive: true, force: true }); } };
}

/** A tiny "browser": keeps cookies between requests. */
class Client {
  constructor(base) { this.base = base; this.cookies = {}; }
  async req(method, url, { form, json, body, headers = {} } = {}) {
    const h = { ...headers };
    const cookie = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    if (cookie) h.cookie = cookie;
    let payload = body;
    if (form) { payload = new URLSearchParams(form).toString(); h['content-type'] = 'application/x-www-form-urlencoded'; }
    if (json) { payload = JSON.stringify(json); h['content-type'] = 'application/json'; }
    const res = await fetch(this.base + url, { method, headers: h, body: payload, redirect: 'manual' });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      const name = pair.slice(0, i);
      const value = pair.slice(i + 1);
      if (value === '' || /expires=Thu, 01 Jan 1970/i.test(c)) delete this.cookies[name]; else this.cookies[name] = value;
    }
    res.text_ = await res.text();
    return res;
  }
  get(url) { return this.req('GET', url); }
  post(url, form) { return this.req('POST', url, { form }); }
  /** Opens a page and returns the hidden _csrf value (and form_token if present). */
  async tokens(url) {
    const r = await this.get(url);
    const csrf = /name="_csrf" value="([^"]+)"/.exec(r.text_);
    const ft = /name="form_token" value="([^"]+)"/.exec(r.text_);
    return { csrf: csrf && csrf[1], formToken: ft && ft[1], html: r.text_ };
  }
  async login(email, password) {
    const { csrf } = await this.tokens('/admin/login');
    return this.post('/admin/login', { _csrf: csrf, email, password });
  }
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (v) return v; await wait(100); }
  return false;
}

module.exports = { startApp, startFakeSmtp, Client, until, wait, root };
