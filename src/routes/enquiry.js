// ---------------------------------------------------------------------------
// enquiry.js  -  the "Book Your Appointment" form.
//
// What happens when a customer presses Submit:
//   1. spam checks (hidden trap field, one-time form token, minimum fill time)
//   2. every field is validated again on the server
//   3. duplicate check (same phone + date + event type within 24 hours)
//   4. enquiry saved in the database
//   5. emails sent in the background: one to the owner, one to the customer
//   6. customer sees the thank-you page
// ---------------------------------------------------------------------------
const crypto = require('crypto');
const express = require('express');
const db = require('../db');
const config = require('../config');
const { csrf, enquiryLimiter } = require('../middleware/security');
const { validateEnquiry, todayIso } = require('../lib/validators');
const mailer = require('../lib/mailer');
const { str } = require('../lib/util');

const router = express.Router();
router.use(csrf);

/** Event types = the active services (except the "other" one) + "Others". */
function eventTypes() {
  const names = db.prepare('SELECT name FROM services WHERE active = 1 AND is_other = 0 ORDER BY sort_order, id').all().map((r) => r.name);
  return [...names, 'Others'];
}

/** Which dropdown option should be pre-selected? (?service=bridal-makeup) */
function preselect(query) {
  const q = str(query.service, 80).toLowerCase();
  if (!q) return '';
  const row = db.prepare('SELECT name, is_other FROM services WHERE active = 1 AND (lower(slug) = ? OR lower(name) = ?)').get(q, q);
  if (!row) return q === 'others' ? 'Others' : '';
  return row.is_other ? 'Others' : row.name;
}

function renderForm(req, res, values = {}, errors = {}, status = 200) {
  // a fresh one-time token each time the form is shown
  req.session.formToken = crypto.randomBytes(16).toString('hex');
  req.session.formAt = Date.now();
  res.status(status).render('enquiry', {
    title: 'Book Your Appointment',
    metaDescription: `Book your makeup appointment with ${res.locals.site.site_name}.`,
    types: eventTypes(), values, errors, minDate: todayIso(), formToken: req.session.formToken,
  });
}

router.get('/', (req, res) => {
  const selected = preselect(req.query);
  renderForm(req, res, selected ? { event_type: selected } : {});
});

router.post('/', enquiryLimiter, (req, res) => {
  const site = res.locals.site;

  // Spam trap: real visitors never see/fill this hidden field
  if (str(req.body.website, 200)) return res.redirect('/enquiry/thank-you');

  // One-time token: stops double-clicks / page refresh from sending twice
  const token = str(req.body.form_token, 64);
  const okToken = req.session.formToken && token && token === req.session.formToken;
  const recentRef = req.session.lastEnquiry && Date.now() - req.session.lastEnquiry.at < 10 * 60 * 1000;
  if (!okToken) {
    if (recentRef) return res.redirect('/enquiry/thank-you'); // already submitted a moment ago
    return renderForm(req, res, req.body, { form: 'This form expired. Please check your details and submit again.' }, 400);
  }
  if (Date.now() - (req.session.formAt || 0) < config.minFormSeconds * 1000) {
    return renderForm(req, res, req.body, { form: 'Please take a moment to complete the form, then submit again.' }, 400);
  }

  const { errors, values } = validateEnquiry(req.body, eventTypes(), site.default_country_code);
  if (Object.keys(errors).length) return renderForm(req, res, values, errors, 422);

  // Duplicate check: same phone + date + event type in the last 24 hours
  const hash = crypto.createHash('sha256').update(`${values.phone_digits}|${values.event_date}|${values.event_type}`).digest('hex');
  const dup = db.prepare("SELECT ref FROM enquiries WHERE dedupe_hash = ? AND created_at > datetime('now', '-1 day')").get(hash);
  delete req.session.formToken;
  if (dup) {
    req.session.lastEnquiry = { ref: dup.ref, at: Date.now() };
    return res.redirect('/enquiry/thank-you');
  }

  // Save
  let ref; let id;
  const insert = db.prepare(`INSERT INTO enquiries (ref, name, phone, email, event_name, event_date, event_time, event_type, event_type_other, location, message, dedupe_hash, ip)
    VALUES (@ref, @name, @phone, @email, @event_name, @event_date, @event_time, @event_type, @event_type_other, @location, @message, @dedupe_hash, @ip)`);
  for (let i = 0; i < 5 && !id; i += 1) {
    ref = `MBR-${todayIso().slice(2).replace(/-/g, '')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    try {
      id = insert.run({ ...values, ref, dedupe_hash: hash, ip: req.ip || '' }).lastInsertRowid;
    } catch (e) {
      if (!String(e.message).includes('UNIQUE')) throw e;
    }
  }
  if (!id) throw new Error('Could not create enquiry reference');

  req.session.lastEnquiry = { ref, at: Date.now() };

  // Emails are sent in the background so the customer does not wait for the mail server
  const enquiry = { ...values, ref };
  const adminUrl = `${res.locals.baseUrl}/admin/enquiries/${id}`;
  setImmediate(async () => {
    const [owner, customer] = await Promise.all([mailer.sendOwnerNotification(enquiry, site, adminUrl), mailer.sendCustomerAcknowledgement(enquiry, site)]);
    db.prepare('UPDATE enquiries SET owner_email_status = ?, customer_email_status = ? WHERE id = ?').run(owner, customer, id);
  });

  return res.redirect('/enquiry/thank-you');
});

router.get('/thank-you', (req, res) => {
  if (!req.session.lastEnquiry) return res.redirect('/enquiry');
  res.render('thank-you', { title: 'Thank You', ref: req.session.lastEnquiry.ref });
});

module.exports = router;
