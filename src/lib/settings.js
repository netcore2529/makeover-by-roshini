// Reads all editable website settings from the database and adds ready-to-use
// links (tel:, WhatsApp, Instagram, mailto ...). Used on every page request.
const db = require('../db');
const { phoneDigits, phoneDisplay, isHttpUrl } = require('./util');

function getAll() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  const cc = s.default_country_code || '91';

  const phone = phoneDigits(s.phone, cc);
  const wa = phoneDigits(s.whatsapp, cc);
  s.phoneDisplay = phoneDisplay(s.phone, cc);
  s.phoneHref = phone ? `tel:+${phone}` : '';
  s.whatsappDisplay = phoneDisplay(s.whatsapp, cc);
  s.whatsappDigits = wa;
  s.whatsappHref = wa ? `https://wa.me/${wa}` : '';
  s.mailHref = s.email ? `mailto:${s.email}` : '';
  s.notifyEmail = s.notify_email || s.email;

  const igUser = (s.instagram_username || '').replace(/^@/, '').trim();
  s.instagramHandle = igUser;
  s.instagramHref = isHttpUrl(s.instagram_url) ? s.instagram_url : igUser ? `https://www.instagram.com/${encodeURIComponent(igUser)}/` : '';
  s.mapsHref = isHttpUrl(s.google_maps_url) ? s.google_maps_url : s.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.address)}` : '';
  s.mapsEmbed = /^https:\/\/www\.google\.com\/maps\/embed/.test(s.google_maps_embed_url || '') ? s.google_maps_embed_url : '';
  s.reviewHref = isHttpUrl(s.google_review_url) ? s.google_review_url : '';
  s.year = new Date().getFullYear();
  s.copyright = s.copyright_text || `\u00A9 ${s.year} ${s.site_name}. All rights reserved.`;
  return s;
}

function set(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}

module.exports = { getAll, set };
