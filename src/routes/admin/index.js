// ---------------------------------------------------------------------------
// admin/index.js  -  everything under /admin :
//   login / logout, dashboard, "my account", test-email, and the sub-sections.
// ---------------------------------------------------------------------------
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../../db');
const config = require('../../config');
const mailer = require('../../lib/mailer');
const chatbot = require('../../lib/chatbot');
const { csrf, loginLimiter, adminLimiter } = require('../../middleware/security');
const { loadUser, requireLogin, requirePermission } = require('../../middleware/auth');
const { str } = require('../../lib/util');
const { wrap, flash, passwordProblem } = require('./helpers');

const router = express.Router();

// A fixed hash used to keep login timing the same whether or not the email exists
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-1', 12);
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
router.use(adminLimiter);
router.use(loadUser);
router.use(csrf);
router.use((req, res, next) => {
  // show a saved message once
  res.locals.flash = req.session.flash || null;
  delete req.session.flash;
  res.locals.adminPath = req.path;
  next();
});

// ---------------- Login / logout ----------------
router.get('/login', (req, res) => {
  if (req.user) return res.redirect('/admin');
  const hasUsers = Boolean(db.prepare('SELECT 1 FROM users LIMIT 1').get());
  res.render('admin/login', { title: 'Admin Login', error: '', email: '', hasUsers });
});

router.post('/login', loginLimiter, wrap(async (req, res) => {
  const email = str(req.body.email, 150).toLowerCase();
  const password = String(req.body.password || '').slice(0, 200);
  const hasUsers = Boolean(db.prepare('SELECT 1 FROM users LIMIT 1').get());
  const fail = (msg, status = 401) => res.status(status).render('admin/login', { title: 'Admin Login', error: msg, email, hasUsers });

  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (u && u.locked_until > Date.now()) {
    const mins = Math.ceil((u.locked_until - Date.now()) / 60000);
    return fail(`Too many wrong attempts. This account is locked for ${mins} more minute(s).`, 429);
  }
  const ok = await bcrypt.compare(password, u ? u.password_hash : DUMMY_HASH);
  if (!u || !u.active || !ok) {
    if (u) {
      const fails = u.failed_attempts + 1;
      if (fails >= MAX_FAILS) db.prepare('UPDATE users SET failed_attempts = 0, locked_until = ? WHERE id = ?').run(Date.now() + LOCK_MINUTES * 60000, u.id);
      else db.prepare('UPDATE users SET failed_attempts = ? WHERE id = ?').run(fails, u.id);
    }
    return fail('Incorrect email or password.');
  }

  db.prepare("UPDATE users SET failed_attempts = 0, locked_until = 0, last_login = datetime('now') WHERE id = ?").run(u.id);
  const returnTo = req.session.returnTo;
  // new session id after login (prevents session fixation)
  req.session.regenerate((err) => {
    if (err) throw err;
    req.session.userId = u.id;
    const safe = typeof returnTo === 'string' && returnTo.startsWith('/admin') && !returnTo.startsWith('//') ? returnTo : '/admin';
    req.session.save(() => res.redirect(safe));
  });
}));

router.post('/logout', (req, res) => {
  req.session.destroy(() => { res.clearCookie('mbr.sid'); res.redirect('/admin/login'); });
});

// Everything below needs a logged-in admin
router.use(requireLogin);

// ---------------- Dashboard ----------------
router.get('/', (req, res) => {
  const count = (sql) => db.prepare(sql).get().n;
  const byStatus = Object.fromEntries(db.prepare('SELECT status, COUNT(*) AS n FROM enquiries GROUP BY status').all().map((r) => [r.status, r.n]));
  const site = res.locals.site;
  const stats = {
    pending: byStatus.Pending || 0, contacted: byStatus.Contacted || 0, confirmed: byStatus.Confirmed || 0, cancelled: byStatus.Cancelled || 0,
    total: count('SELECT COUNT(*) AS n FROM enquiries'),
    photos: count('SELECT COUNT(*) AS n FROM photos'),
    services: count('SELECT COUNT(*) AS n FROM services WHERE active = 1'),
    testimonials: count('SELECT COUNT(*) AS n FROM testimonials WHERE active = 1'),
  };
  const latest = db.prepare('SELECT * FROM enquiries ORDER BY id DESC LIMIT 6').all();
  const todo = [];
  if (!config.smtp.configured) todo.push({ text: 'Email is not set up yet - new enquiries are saved but no emails are sent.', link: null, help: 'Fill the SMTP lines in the .env file (README step 8).' });
  if (!site.instagramHandle && !site.instagramHref) todo.push({ text: 'Add your Instagram username so the Instagram icon appears.', link: '/admin/settings/business' });
  if (!site.address) todo.push({ text: 'Add your business location (address).', link: '/admin/settings/business' });
  if (!site.mapsHref || !site.google_maps_url) todo.push({ text: 'Add your Google Maps link.', link: '/admin/settings/business' });
  if (!site.reviewHref) todo.push({ text: 'Add your Google review link to show the "Write a Review" button.', link: '/admin/settings/business' });
  if (!stats.photos) todo.push({ text: 'Upload your first gallery photos.', link: '/admin/photos' });
  res.render('admin/dashboard', {
    title: 'Dashboard', section: 'dashboard', stats, latest, todo,
    smtpOk: config.smtp.configured, aiOn: chatbot.usingAi(),
  });
});

router.post('/test-email', requirePermission('content'), wrap(async (req, res) => {
  const site = res.locals.site;
  const check = await mailer.verify();
  if (!check.ok) { flash(req, 'error', `Email is not working: ${check.error}`); return res.redirect('/admin'); }
  const result = await mailer.sendTestEmail(site.notifyEmail, site);
  flash(req, result === 'sent' ? 'success' : 'error', result === 'sent' ? `Test email sent to ${site.notifyEmail}. Check that inbox (and spam folder).` : 'The email server accepted the login but the message could not be sent.');
  res.redirect('/admin');
}));

// ---------------- My account ----------------
router.get('/account', (req, res) => res.render('admin/account', { title: 'My Account', section: 'account', error: '' }));

router.post('/account', wrap(async (req, res) => {
  const name = str(req.body.name, 80);
  const current = String(req.body.current_password || '');
  const next = String(req.body.new_password || '');
  const confirm = String(req.body.confirm_password || '');
  const bad = (error) => res.status(422).render('admin/account', { title: 'My Account', section: 'account', error });

  if (name.length < 2) return bad('Please enter your name.');
  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, req.user.id);

  if (next || current || confirm) {
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    if (!(await bcrypt.compare(current, row.password_hash))) return bad('Your current password is not correct.');
    if (next !== confirm) return bad('The new password and confirmation do not match.');
    const problem = passwordProblem(next);
    if (problem) return bad(problem);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await bcrypt.hash(next, 12), req.user.id);
    // log out every other device, then keep this one logged in with a new session id
    db.prepare("DELETE FROM sessions WHERE json_extract(data, '$.userId') = ?").run(req.user.id);
    const uid = req.user.id;
    return req.session.regenerate((err) => {
      if (err) throw err;
      req.session.userId = uid;
      flash(req, 'success', 'Your account was updated and your password changed.');
      req.session.save(() => res.redirect('/admin/account'));
    });
  }
  flash(req, 'success', 'Your account was updated.');
  return res.redirect('/admin/account');
}));

// ---------------- Sections ----------------
router.use(require('./site'));
router.use(require('./gallery'));
router.use(require('./services'));
router.use(require('./enquiries'));
router.use(require('./users'));

module.exports = router;
