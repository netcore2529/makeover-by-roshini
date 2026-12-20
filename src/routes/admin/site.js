// ---------------------------------------------------------------------------
// admin/site.js  -  "content" permission: Website Info, Logo & Photos, Page
// Content, Chatbot settings, plus testimonials / offers / FAQ lists.
// ---------------------------------------------------------------------------
const express = require('express');
const db = require('../../db');
const settings = require('../../lib/settings');
const { SECTIONS } = require('../../settingsSchema');
const { requirePermission } = require('../../middleware/auth');
const { processImage, removeUpload, urlFor } = require('../../lib/images');
const { EMAIL_RE } = require('../../lib/validators');
const { str, isHttpUrl } = require('../../lib/util');
const { moveRow, nextOrder } = require('../../lib/order');
const { wrap, flash, upload, safeUpload, intOr } = require('./helpers');

const router = express.Router();
// NOTE: permission checks are tied to the paths of THIS file only (otherwise they would block other sections)
router.use(['/settings', '/testimonials', '/offers', '/faqs'], requirePermission('content'));

// ---------------- Settings pages (generated from settingsSchema.js) ----------------
function loadSection(req, res, next) {
  const section = SECTIONS[req.params.section];
  if (!section) return next('route');
  req.section = section;
  return next();
}

router.get('/settings/:section', loadSection, (req, res) => {
  res.render('admin/settings', { title: req.section.title, section: `settings-${req.params.section}`, sectionKey: req.params.section, def: req.section, values: res.locals.site, errors: {} });
});

const sectionUpload = (req, res, next) => {
  const section = SECTIONS[req.params.section];
  if (!section) return next('route');
  const imageFields = section.groups.flatMap((g) => g.fields).filter((f) => f.type === 'image').map((f) => ({ name: f.key, maxCount: 1 }));
  const mw = imageFields.length ? upload.fields(imageFields) : upload.none();
  return safeUpload(mw, `/admin/settings/${req.params.section}`)(req, res, next);
};

router.post('/settings/:section', sectionUpload, loadSection, wrap(async (req, res) => {
  const fields = req.section.groups.flatMap((g) => g.fields);
  const current = res.locals.site;
  const updates = {};
  const errors = {};

  for (const f of fields) {
    if (f.type === 'image') continue;
    let v = f.type === 'checkbox' ? (str(req.body[f.key], 3) === '1' ? '1' : '0') : str(req.body[f.key], f.max || 500);
    if (f.type === 'tel' && v) v = v.replace(/[^\d+\s()-]/g, '');
    if (f.required && !v) errors[f.key] = 'This field is required.';
    else if (f.type === 'email' && v && !EMAIL_RE.test(v)) errors[f.key] = 'Please enter a valid email address.';
    else if (f.type === 'url' && v && !isHttpUrl(v)) errors[f.key] = 'Please enter a full link starting with https://';
    else if (f.type === 'tel' && v && !/^[+\d\s()-]{7,20}$/.test(v)) errors[f.key] = 'Please enter a valid phone number.';
    else if (f.key === 'google_maps_embed_url' && v && !/^https:\/\/www\.google\.com\/maps\/embed/.test(v)) errors[f.key] = 'This must be the embed link that starts with https://www.google.com/maps/embed';
    else if (f.key === 'instagram_username') v = v.replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, '');
    updates[f.key] = v;
  }

  if (Object.keys(errors).length) {
    return res.status(422).render('admin/settings', { title: req.section.title, section: `settings-${req.params.section}`, sectionKey: req.params.section, def: req.section, values: { ...current, ...updates }, errors });
  }

  // images: new upload replaces old; "remove" box puts back the default
  const oldFiles = [];
  for (const f of fields.filter((x) => x.type === 'image')) {
    const file = req.files && req.files[f.key] && req.files[f.key][0];
    if (file) {
      try {
        const out = await processImage(file.buffer, { maxWidth: 1800, thumb: false });
        oldFiles.push(current[f.key]);
        updates[f.key] = urlFor(out.filename);
      } catch (e) {
        flash(req, 'error', `${f.label}: ${e.message}`);
        return res.redirect(`/admin/settings/${req.params.section}`);
      }
    } else if (str(req.body[`remove_${f.key}`], 2) === '1') {
      oldFiles.push(current[f.key]);
      updates[f.key] = f.def;
    }
  }

  db.transaction(() => { for (const [k, v] of Object.entries(updates)) settings.set(k, v); })();
  oldFiles.filter((p) => p && p.startsWith('/uploads/')).forEach(removeUpload);
  flash(req, 'success', `${req.section.title} saved. The website is updated.`);
  res.redirect(`/admin/settings/${req.params.section}`);
}));

// ---------------- Small lists: testimonials, offers, FAQs ----------------
const LISTS = {
  testimonials: {
    title: 'Customer Testimonials', singular: 'testimonial', table: 'testimonials',
    intro: 'Reviews shown on the home page. Only add genuine feedback from real customers.',
    fields: [
      { name: 'name', label: 'Customer name', type: 'text', required: true, max: 80 },
      { name: 'event', label: 'Event (optional)', type: 'text', max: 80, placeholder: 'e.g. Bridal makeup' },
      { name: 'rating', label: 'Rating', type: 'rating' },
      { name: 'message', label: 'Testimonial', type: 'textarea', required: true, max: 600 },
    ],
    summary: (r) => `${'\u2605'.repeat(r.rating)} ${r.name}${r.event ? ` - ${r.event}` : ''}`,
  },
  offers: {
    title: 'Special Offers & Announcements', singular: 'offer', table: 'offers',
    intro: 'Offers appear on the home page. (For a banner across the top of every page, use Page Content > Announcement bar.)',
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, max: 100 },
      { name: 'description', label: 'Details', type: 'textarea', max: 400 },
    ],
    summary: (r) => r.title,
  },
  faqs: {
    title: 'Chatbot FAQs', singular: 'FAQ', table: 'faqs',
    intro: 'Questions and answers the chatbot may use. Only write facts that are true - the chatbot repeats them to customers.',
    fields: [
      { name: 'question', label: 'Question', type: 'text', required: true, max: 200 },
      { name: 'answer', label: 'Answer', type: 'textarea', required: true, max: 800 },
    ],
    summary: (r) => r.question,
  },
};

function readFields(cfg, body) {
  const values = {};
  const errors = [];
  for (const f of cfg.fields) {
    if (f.type === 'rating') values[f.name] = Math.min(5, Math.max(1, intOr(body[f.name], 5)));
    else values[f.name] = str(body[f.name], f.max || 300);
    if (f.required && !values[f.name]) errors.push(`${f.label} is required.`);
  }
  values.active = str(body.active, 3) === '1' ? 1 : 0;
  return { values, errors };
}

Object.entries(LISTS).forEach(([slug, cfg]) => {
  const t = cfg.table;
  router.get(`/${slug}`, (req, res) => {
    const items = db.prepare(`SELECT * FROM ${t} ORDER BY sort_order, id`).all();
    res.render('admin/simple-list', { title: cfg.title, section: slug, slug, cfg, items });
  });
  router.post(`/${slug}`, (req, res) => {
    const { values, errors } = readFields(cfg, req.body);
    if (errors.length) { flash(req, 'error', errors.join(' ')); return res.redirect(`/admin/${slug}`); }
    const cols = [...cfg.fields.map((f) => f.name), 'active', 'sort_order'];
    db.prepare(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map((c) => `@${c}`).join(', ')})`).run({ ...values, sort_order: nextOrder(t) });
    flash(req, 'success', `New ${cfg.singular} added.`);
    return res.redirect(`/admin/${slug}`);
  });
  router.post(`/${slug}/:id`, (req, res) => {
    const { values, errors } = readFields(cfg, req.body);
    if (errors.length) { flash(req, 'error', errors.join(' ')); return res.redirect(`/admin/${slug}`); }
    const cols = [...cfg.fields.map((f) => f.name), 'active'];
    db.prepare(`UPDATE ${t} SET ${cols.map((c) => `${c} = @${c}`).join(', ')} WHERE id = @id`).run({ ...values, id: Number(req.params.id) });
    flash(req, 'success', `${cfg.singular[0].toUpperCase()}${cfg.singular.slice(1)} saved.`);
    return res.redirect(`/admin/${slug}`);
  });
  router.post(`/${slug}/:id/delete`, (req, res) => {
    db.prepare(`DELETE FROM ${t} WHERE id = ?`).run(Number(req.params.id));
    flash(req, 'success', `${cfg.singular[0].toUpperCase()}${cfg.singular.slice(1)} deleted.`);
    return res.redirect(`/admin/${slug}`);
  });
  router.post(`/${slug}/:id/move`, (req, res) => {
    moveRow(t, req.params.id, req.body.dir === 'up' ? 'up' : 'down');
    return res.redirect(`/admin/${slug}`);
  });
});

module.exports = router;
