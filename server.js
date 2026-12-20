// ---------------------------------------------------------------------------
// server.js  -  the starting point of the website.
// Run it with:  npm start     (then open http://localhost:3000)
// ---------------------------------------------------------------------------
const path = require('path');
const express = require('express');
const session = require('express-session');

const config = require('./src/config');
require('./src/db'); // creates the tables + starting data on first run
const SqliteStore = require('./src/lib/sessionStore');
const settings = require('./src/lib/settings');
const db = require('./src/db');
const { icon } = require('./src/lib/icons');
const util = require('./src/lib/util');
const { securityHeaders } = require('./src/middleware/security');

const app = express();
if (config.trustProxy) app.set('trust proxy', 1); // needed behind Nginx / Render / Railway for correct visitor IPs
app.disable('x-powered-by');
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(securityHeaders);

// Static files: your uploaded photos and the site's own CSS/JS/images.
app.use('/uploads', express.static(config.uploadDir, {
  maxAge: '30d', immutable: true, index: false, dotfiles: 'deny',
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
}));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: config.isProd ? '7d' : 0, index: false }));

app.use(express.urlencoded({ extended: false, limit: '100kb' }));
app.use(express.json({ limit: '20kb' }));

// Login sessions (stored in the database, cookie cannot be read by JavaScript)
app.use(session({
  name: 'mbr.sid',
  secret: config.sessionSecret,
  resave: false,
  saveUninitialized: false,
  store: new SqliteStore(),
  cookie: { httpOnly: true, sameSite: 'lax', secure: 'auto', maxAge: 8 * 60 * 60 * 1000 },
}));

// Values every page can use: <%= site.phone %>, icon('phone'), etc.
app.use((req, res, next) => {
  res.locals.site = settings.getAll();
  res.locals.footerServices = db.prepare('SELECT name, slug FROM services WHERE active = 1 ORDER BY sort_order, id LIMIT 8').all();
  res.locals.icon = icon;
  res.locals.util = util;
  res.locals.path = req.path;
  res.locals.baseUrl = config.siteUrl || `${req.protocol}://${req.get('host')}`;
  res.locals.flash = null;
  res.locals.csrfToken = '';
  res.locals.pageTitle = '';
  res.locals.metaDescription = '';
  next();
});

app.use('/admin', require('./src/routes/admin'));
app.use('/api', require('./src/routes/chat'));
app.use('/enquiry', require('./src/routes/enquiry'));
app.use('/', require('./src/routes/public'));

// 404
app.use((req, res) => res.status(404).render('error', { title: 'Page not found', message: 'Sorry, we could not find that page.', status: 404 }));

// Any error (bad form token, upload problem ...)
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500);
  if (status >= 500) console.error(err);
  let message = status >= 500 ? 'Something went wrong on our side. Please try again in a moment.' : err.message;
  if (err.code === 'LIMIT_FILE_SIZE') message = 'That image is too large (maximum 8 MB each).';
  if (req.path.startsWith('/api/')) return res.status(status).json({ error: message });
  return res.status(status).render('error', { title: 'Oops', message, status });
});

if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`\n  Website running:  http://localhost:${config.port}`);
    console.log(`  Admin login:      http://localhost:${config.port}/admin\n`);
    if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) console.log('  No admin account yet. Create one with:  npm run create-admin\n');
    if (!config.smtp.configured) console.log('  Note: email (SMTP) is not configured yet - enquiries are saved but emails are not sent. See README step 8.\n');
  });
}

module.exports = app;
