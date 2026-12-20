// Small helper functions used in many places.

/** "Bridal Makeup" -> "bridal-makeup" (used for web addresses and filters) */
function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'item';
}

/** Takes whatever the browser sent for a field and returns one clean string. */
function str(value, max = 500) {
  if (Array.isArray(value)) value = value[value.length - 1]; // checkboxes send ['0','1']
  if (value === undefined || value === null) return '';
  return String(value).replace(/\u0000/g, '').trim().slice(0, max);
}

/**
 * Turns any phone number into digits with country code.
 * "80502 62009" (country 91) -> "918050262009"
 * "+91 80502 62009"          -> "918050262009"
 */
function phoneDigits(raw, countryCode = '91') {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (!d) return '';
  if (d.startsWith('+')) return d.slice(1).replace(/\D/g, '');
  d = d.replace(/\D/g, '');
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) return `${countryCode}${d}`;
  return d;
}

/** "918050262009" -> "+91 80502 62009" for display (India style), else "+<digits>" */
function phoneDisplay(raw, countryCode = '91') {
  const d = phoneDigits(raw, countryCode);
  if (!d) return '';
  if (d.startsWith('91') && d.length === 12) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return `+${d}`;
}

/** Splits a long text into paragraphs (blank line = new paragraph). */
function paragraphs(text) {
  return String(text || '')
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.replace(/\r?\n/g, ' ').trim())
    .filter(Boolean);
}

/** Splits text into one item per line (used for the "Why choose us" list). */
function lines(text) {
  return String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

/** True only for http:// or https:// links (blocks javascript: links). */
function isHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatTime(hhmm) {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm || '');
  if (!m) return hhmm || '';
  let h = Number(m[1]);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m[2]} ${ampm}`;
}

function formatDateTime(sqlUtc) {
  if (!sqlUtc) return '';
  const d = new Date(`${sqlUtc.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return sqlUtc;
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Escapes text before it is placed inside an HTML email. */
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

module.exports = { slugify, str, phoneDigits, phoneDisplay, paragraphs, lines, isHttpUrl, formatDate, formatTime, formatDateTime, escapeHtml };
