// ---------------------------------------------------------------------------
// config.js  -  reads settings from the .env file (and the environment) once,
// so the rest of the code can simply do:  const config = require('./config')
// Secrets (passwords, API keys) live ONLY in .env on the server - never in
// the browser code and never in the database.
// ---------------------------------------------------------------------------
require('dotenv').config();
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const root = path.join(__dirname, '..');
const env = process.env.NODE_ENV || 'development';

// Folders are relative to the project unless you give an absolute path.
const dataDir = path.resolve(root, process.env.DATA_DIR || 'data');
const uploadDir = path.resolve(root, process.env.UPLOAD_DIR || 'uploads');
fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadDir, { recursive: true });

// The session secret signs the login cookie. If you did not set one in .env
// we create a strong random one once and keep it in the data folder, so
// logins survive a restart. (Setting SESSION_SECRET yourself is still best.)
function getSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32) {
    return process.env.SESSION_SECRET;
  }
  const file = path.join(dataDir, 'session-secret.txt');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  const secret = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

const smtpHost = (process.env.SMTP_HOST || '').trim();

module.exports = {
  root,
  env,
  isProd: env === 'production',
  port: Number(process.env.PORT) || 3000,
  siteUrl: (process.env.SITE_URL || '').trim().replace(/\/+$/, ''),
  // Set TRUST_PROXY=1 when the site runs behind Nginx / Render / Railway etc.
  trustProxy: process.env.TRUST_PROXY === '1' || process.env.TRUST_PROXY === 'true',
  dataDir,
  uploadDir,
  // Seconds a form must be open before it can be sent (blocks simple bots). Tests set 0.
  minFormSeconds: process.env.FORM_MIN_SECONDS !== undefined ? Number(process.env.FORM_MIN_SECONDS) : 3,
  sessionSecret: getSessionSecret(),
  smtp: {
    host: smtpHost,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true' || Number(process.env.SMTP_PORT) === 465,
    user: (process.env.SMTP_USER || '').trim(),
    pass: process.env.SMTP_PASS || '',
    from: (process.env.MAIL_FROM || '').trim(),
    // the sample password from .env.example does not count as "configured"
    configured: Boolean(smtpHost && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_PASS !== 'your-16-letter-app-password'),
  },
  chatbot: {
    apiKey: (process.env.ANTHROPIC_API_KEY || '').trim(),
    model: (process.env.CHATBOT_MODEL || 'claude-haiku-5-5').trim(),
  },
};
