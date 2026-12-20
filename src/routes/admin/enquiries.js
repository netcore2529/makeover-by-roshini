// ---------------------------------------------------------------------------
// admin/enquiries.js  -  "enquiries" permission: view customer enquiries,
// change status, add notes, delete, and export to CSV/Excel.
// ---------------------------------------------------------------------------
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { str, formatDate, formatTime, formatDateTime, phoneDigits } = require('../../lib/util');
const { toCsv } = require('../../lib/csv');
const { flash, intOr } = require('./helpers');

const router = express.Router();
router.use('/enquiries', requirePermission('enquiries'));

const STATUSES = ['Pending', 'Contacted', 'Confirmed', 'Cancelled'];
const PAGE_SIZE = 20;

/** Builds the WHERE part from ?status= and ?q= */
function filters(query) {
  const where = [];
  const params = [];
  if (STATUSES.includes(query.status)) { where.push('status = ?'); params.push(query.status); }
  const q = str(query.q, 80);
  if (q) {
    where.push('(name LIKE ? OR phone LIKE ? OR email LIKE ? OR event_name LIKE ? OR event_type LIKE ? OR location LIKE ? OR ref LIKE ?)');
    const like = `%${q.replace(/[%_]/g, '')}%`;
    params.push(like, like, like, like, like, like, like);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(query.from || '')) { where.push('event_date >= ?'); params.push(query.from); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(query.to || '')) { where.push('event_date <= ?'); params.push(query.to); }
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params, q };
}

router.get('/enquiries', (req, res) => {
  const f = filters(req.query);
  const total = db.prepare(`SELECT COUNT(*) AS n FROM enquiries ${f.sql}`).get(...f.params).n;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, intOr(req.query.page, 1)), pages);
  const rows = db.prepare(`SELECT * FROM enquiries ${f.sql} ORDER BY id DESC LIMIT ? OFFSET ?`).all(...f.params, PAGE_SIZE, (page - 1) * PAGE_SIZE);
  const qs = new URLSearchParams(Object.entries({ status: req.query.status, q: f.q, from: req.query.from, to: req.query.to }).filter(([, v]) => v)).toString();
  res.render('admin/enquiries', { title: 'Enquiries', section: 'enquiries', rows, total, page, pages, statuses: STATUSES, query: { status: req.query.status || '', q: f.q, from: req.query.from || '', to: req.query.to || '' }, qs });
});

// Must be defined BEFORE "/enquiries/:id"
router.get('/enquiries/export.csv', (req, res) => {
  const f = filters(req.query);
  const rows = db.prepare(`SELECT * FROM enquiries ${f.sql} ORDER BY id DESC`).all(...f.params);
  const headers = ['Reference', 'Received', 'Status', 'Customer name', 'Mobile', 'Email', 'Event name', 'Event type', 'Other (specified)', 'Event date', 'Event time', 'Location', 'Additional details', 'Admin note'];
  const data = rows.map((r) => [r.ref, formatDateTime(r.created_at), r.status, r.name, r.phone, r.email, r.event_name, r.event_type, r.event_type_other, formatDate(r.event_date), formatTime(r.event_time), r.location, r.message, r.admin_note]);
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="enquiries-${new Date().toISOString().slice(0, 10)}.csv"` });
  res.send(toCsv(headers, data));
});

router.get('/enquiries/:id', (req, res, next) => {
  const e = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(Number(req.params.id));
  if (!e) return next();
  const wa = phoneDigits(e.phone, res.locals.site.default_country_code);
  res.render('admin/enquiry', { title: `Enquiry ${e.ref}`, section: 'enquiries', e, statuses: STATUSES, waHref: wa ? `https://wa.me/${wa}` : '' });
});

router.post('/enquiries/:id/status', (req, res) => {
  const status = STATUSES.includes(req.body.status) ? req.body.status : null;
  if (!status) { flash(req, 'error', 'Invalid status.'); return res.redirect('/admin/enquiries'); }
  if (req.body.note !== undefined) db.prepare('UPDATE enquiries SET status = ?, admin_note = ? WHERE id = ?').run(status, str(req.body.note, 1000), Number(req.params.id));
  else db.prepare('UPDATE enquiries SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  flash(req, 'success', `Status updated to ${status}.`);
  const back = String(req.body.back || '');
  res.redirect(back.startsWith('/admin/enquiries') ? back : `/admin/enquiries/${Number(req.params.id)}`);
});

router.post('/enquiries/:id/delete', (req, res) => {
  db.prepare('DELETE FROM enquiries WHERE id = ?').run(Number(req.params.id));
  flash(req, 'success', 'Enquiry deleted.');
  res.redirect('/admin/enquiries');
});

module.exports = router;
