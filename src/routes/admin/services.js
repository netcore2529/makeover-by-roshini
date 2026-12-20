// ---------------------------------------------------------------------------
// admin/services.js  -  "services" permission: add / edit / delete / reorder
// services. These show on the Services page, the home page, the footer, the
// enquiry-form dropdown and the chatbot.
// ---------------------------------------------------------------------------
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { processImage, removeUpload, upload, urlFor } = require('../../lib/images');
const { str, slugify } = require('../../lib/util');
const { moveRow, nextOrder } = require('../../lib/order');
const { wrap, flash, safeUpload } = require('./helpers');

const router = express.Router();
router.use('/services', requirePermission('services'));

function uniqueSlug(name, ignoreId = 0) {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; db.prepare('SELECT 1 FROM services WHERE slug = ? AND id != ?').get(slug, ignoreId); i += 1) slug = `${base}-${i}`;
  return slug;
}

router.get('/services', (req, res) => {
  const services = db.prepare('SELECT * FROM services ORDER BY sort_order, id').all();
  res.render('admin/services', { title: 'Services', section: 'services', services });
});

router.get('/services/new', (req, res) => {
  res.render('admin/service-form', { title: 'Add Service', section: 'services', service: { name: '', description: '', price_text: '', active: 1, is_other: 0, image: '' }, isNew: true, error: '' });
});

router.get('/services/:id', (req, res, next) => {
  const service = db.prepare('SELECT * FROM services WHERE id = ?').get(Number(req.params.id));
  if (!service) return next();
  return res.render('admin/service-form', { title: `Edit: ${service.name}`, section: 'services', service, isNew: false, error: '' });
});

/** Shared by "create" and "update". */
async function save(req, res, existing) {
  const body = req.body;
  const data = {
    name: str(body.name, 80),
    description: str(body.description, 600),
    price_text: str(body.price_text, 80),
    active: str(body.active, 2) === '1' ? 1 : 0,
    is_other: str(body.is_other, 2) === '1' ? 1 : 0,
  };
  const back = existing ? `/admin/services/${existing.id}` : '/admin/services/new';
  if (data.name.length < 2) { flash(req, 'error', 'Please enter the service name.'); return res.redirect(back); }
  if (data.name.toLowerCase() === 'others') { flash(req, 'error', 'The name "Others" is reserved for the enquiry form. Please choose another name.'); return res.redirect(back); }

  let image = existing ? existing.image : '';
  const file = req.file;
  if (file) {
    try {
      const out = await processImage(file.buffer, { maxWidth: 1200, thumb: false });
      if (existing && existing.image) removeUpload(existing.image);
      image = urlFor(out.filename);
    } catch (e) { flash(req, 'error', e.message); return res.redirect(back); }
  } else if (existing && str(body.remove_image, 2) === '1') {
    removeUpload(existing.image);
    image = '';
  }

  if (existing) {
    db.prepare('UPDATE services SET name = ?, slug = ?, description = ?, price_text = ?, image = ?, active = ?, is_other = ? WHERE id = ?')
      .run(data.name, uniqueSlug(data.name, existing.id), data.description, data.price_text, image, data.active, data.is_other, existing.id);
    flash(req, 'success', 'Service saved. The website is updated.');
  } else {
    db.prepare('INSERT INTO services (name, slug, description, price_text, image, active, is_other, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(data.name, uniqueSlug(data.name), data.description, data.price_text, image, data.active, data.is_other, nextOrder('services'));
    flash(req, 'success', 'New service added. It now shows on the website and in the enquiry form.');
  }
  return res.redirect('/admin/services');
}

router.post('/services', safeUpload(upload.single('image'), '/admin/services/new'), wrap((req, res) => save(req, res, null)));

router.post('/services/:id', safeUpload(upload.single('image'), (req) => `/admin/services/${req.params.id}`), wrap((req, res, next) => {
  const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(Number(req.params.id));
  if (!existing) return next();
  return save(req, res, existing);
}));

router.post('/services/:id/delete', (req, res) => {
  const s = db.prepare('SELECT * FROM services WHERE id = ?').get(Number(req.params.id));
  if (s) {
    db.prepare('DELETE FROM services WHERE id = ?').run(s.id);
    removeUpload(s.image);
    flash(req, 'success', `"${s.name}" deleted.`);
  }
  res.redirect('/admin/services');
});

router.post('/services/:id/toggle', (req, res) => {
  db.prepare('UPDATE services SET active = 1 - active WHERE id = ?').run(Number(req.params.id));
  res.redirect('/admin/services');
});

router.post('/services/:id/move', (req, res) => {
  moveRow('services', req.params.id, req.body.dir === 'up' ? 'up' : 'down');
  res.redirect('/admin/services');
});

module.exports = router;
