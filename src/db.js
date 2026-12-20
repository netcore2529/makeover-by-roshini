// ---------------------------------------------------------------------------
// db.js  -  opens the SQLite database (one file: data/app.db), creates every
// table on first start, and fills in sensible starting data.
//
// SQLite needs no separate database server - perfect for a small business
// site. Back up the file in the data folder + the uploads folder = full backup.
// ---------------------------------------------------------------------------
const path = require('path');
const Database = require('better-sqlite3');
const config = require('./config');
const { DEFAULTS } = require('./settingsSchema');
const { slugify } = require('./lib/util');

const db = new Database(path.join(config.dataDir, 'app.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  permissions TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  last_login TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  price_text TEXT NOT NULL DEFAULT '',
  is_other INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  filename TEXT NOT NULL,
  thumb TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS testimonials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  event TEXT NOT NULL DEFAULT '',
  rating INTEGER NOT NULL DEFAULT 5,
  message TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS faqs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS enquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  event_name TEXT NOT NULL,
  event_date TEXT NOT NULL,
  event_time TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_type_other TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Pending',
  admin_note TEXT NOT NULL DEFAULT '',
  owner_email_status TEXT NOT NULL DEFAULT 'pending',
  customer_email_status TEXT NOT NULL DEFAULT 'pending',
  dedupe_hash TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_enquiries_status ON enquiries(status);
CREATE INDEX IF NOT EXISTS idx_enquiries_dedupe ON enquiries(dedupe_hash, created_at);
CREATE INDEX IF NOT EXISTS idx_photos_category ON photos(category_id);
`);

// ---- Starting data (only inserted when empty / missing) --------------------
const DEFAULT_SERVICES = [
  ['Bridal Makeup', 'Your wedding-day look, planned around your outfit, skin tone and personal style - flawless, comfortable and photo-ready from morning to night.'],
  ['Reception Makeup', 'An elegant evening look with long-lasting finish that shines in photographs and on the dance floor.'],
  ['Party Makeup', 'Glamorous looks for birthdays, parties and celebrations - from soft and natural to bold and dramatic.'],
  ['Baby Shower Makeup', 'A fresh, glowing and comfortable look to celebrate the mum-to-be in style.'],
  ['Half Saree Makeup', 'Traditional half-saree ceremony looks with a graceful, festive finish.'],
  ['Hairstyle', 'Buns, braids, curls and bridal styling to complete your look.'],
  ['Saree Box Folding', 'Neat, professional saree pleating and box folding so your drape looks perfect all day.'],
  ['Nail Art', 'Beautiful nail designs to match your outfit and occasion.'],
  ['Pre-Wedding Makeup', 'Camera-ready makeup for pre-wedding shoots, engagements and sangeet.'],
  ['Guest Makeup', 'Look your best as a wedding guest - quick, polished and tailored to your outfit.'],
];

const DEFAULT_CATEGORIES = [
  'Bridal Makeup', 'Reception Makeup', 'Party Makeup', 'Baby Shower Makeup', 'Half Saree Makeup',
  'Hairstyle', 'Pre-Wedding Makeup', 'Guest Makeup', 'Nail Art', 'Other Work',
];

const seed = db.transaction(() => {
  // Settings: add any key that is missing (so new features appear after updates)
  const addSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(DEFAULTS)) addSetting.run(k, v);

  if (db.prepare('SELECT COUNT(*) AS n FROM services').get().n === 0) {
    const add = db.prepare('INSERT INTO services (name, slug, description, is_other, sort_order) VALUES (?, ?, ?, ?, ?)');
    DEFAULT_SERVICES.forEach(([name, desc], i) => add.run(name, slugify(name), desc, 0, i + 1));
    add.run('Other Makeup Services', 'other-makeup-services', 'Have something different in mind? Tell us about your event and we will create a custom look for you.', 1, DEFAULT_SERVICES.length + 1);
  }

  if (db.prepare('SELECT COUNT(*) AS n FROM categories').get().n === 0) {
    const add = db.prepare('INSERT INTO categories (name, slug, sort_order) VALUES (?, ?, ?)');
    DEFAULT_CATEGORIES.forEach((name, i) => add.run(name, slugify(name), i + 1));
  }

  if (db.prepare('SELECT COUNT(*) AS n FROM faqs').get().n === 0) {
    const add = db.prepare('INSERT INTO faqs (question, answer, sort_order) VALUES (?, ?, ?)');
    add.run('How do I book an appointment?', 'Open the Enquiry page, fill in your name, phone number, email, event details and location, and submit the form. Our team will contact you to confirm.', 1);
    add.run('How can I contact you?', 'You can call or WhatsApp us, send an email, or use the enquiry form on this website. Our contact details are on the Contact page.', 2);
  }
});
seed();

module.exports = db;
