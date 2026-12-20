// ---------------------------------------------------------------------------
// admin/gallery.js  -  "gallery" permission: upload / edit / delete / reorder
// photos and manage the photo categories.
// ---------------------------------------------------------------------------
const express = require('express');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { processImage, removeUpload, upload } = require('../../lib/images');
const { str, slugify } = require('../../lib/util');
const { moveRow, nextOrder, topOrder } = require('../../lib/order');
const { wrap, flash, safeUpload, intOr } = require('./helpers');

const router = express.Router();
router.use(['/photos', '/categories'], requirePermission('gallery'));

const PHOTO_ORDER = 'sort_order, id DESC'; // same order the public gallery uses

// ---------------- Photos ----------------
router.get('/photos', (req, res) => {
  const categoryId = req.query.category ? intOr(req.query.category, 0) : 0;
  const filter = req.query.category === 'none' ? 'p.category_id IS NULL' : categoryId ? 'p.category_id = ?' : '1=1';
  const photos = db.prepare(`SELECT p.*, c.name AS category FROM photos p LEFT JOIN categories c ON c.id = p.category_id WHERE ${filter} ORDER BY p.sort_order, p.id DESC`).all(...(categoryId ? [categoryId] : []));
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order, id').all();
  const total = db.prepare('SELECT COUNT(*) AS n FROM photos').get().n;
  res.render('admin/photos', { title: 'Photos', section: 'photos', photos, categories, activeCategory: req.query.category || '', total });
});

router.post('/photos/upload', safeUpload(upload.array('photos', 20), '/admin/photos'), wrap(async (req, res) => {
  const files = req.files || [];
  if (!files.length) { flash(req, 'error', 'Please choose at least one photo.'); return res.redirect('/admin/photos'); }
  const category = db.prepare('SELECT id FROM categories WHERE id = ?').get(intOr(req.body.category_id, 0));
  const title = str(req.body.title, 120);
  const feature = str(req.body.featured, 2) === '1' ? 1 : 0;

  let added = 0;
  const failed = [];
  for (const file of files) {
    try {
      const out = await processImage(file.buffer, { maxWidth: 1800, thumbWidth: 640, thumb: true });
      db.prepare('INSERT INTO photos (filename, thumb, title, category_id, featured, sort_order) VALUES (?, ?, ?, ?, ?, ?)')
        .run(out.filename, out.thumb, files.length === 1 ? title : '', category ? category.id : null, feature, topOrder('photos'));
      added += 1;
    } catch (e) {
      failed.push(`${file.originalname} (${e.message})`);
    }
  }
  if (added) flash(req, failed.length ? 'error' : 'success', `${added} photo${added > 1 ? 's' : ''} uploaded and now showing on the website.${failed.length ? ` Not uploaded: ${failed.join('; ')}` : ''}`);
  else flash(req, 'error', `No photos were uploaded: ${failed.join('; ')}`);
  res.redirect('/admin/photos');
}));

router.post('/photos/:id', (req, res) => {
  const category = db.prepare('SELECT id FROM categories WHERE id = ?').get(intOr(req.body.category_id, 0));
  db.prepare('UPDATE photos SET title = ?, description = ?, category_id = ?, featured = ? WHERE id = ?')
    .run(str(req.body.title, 120), str(req.body.description, 500), category ? category.id : null, str(req.body.featured, 2) === '1' ? 1 : 0, Number(req.params.id));
  flash(req, 'success', 'Photo details saved.');
  res.redirect(req.body.back && String(req.body.back).startsWith('/admin/photos') ? req.body.back : '/admin/photos');
});

router.post('/photos/:id/delete', (req, res) => {
  const p = db.prepare('SELECT * FROM photos WHERE id = ?').get(Number(req.params.id));
  if (p) {
    db.prepare('DELETE FROM photos WHERE id = ?').run(p.id);
    removeUpload(p.filename);
    removeUpload(p.thumb);
    flash(req, 'success', 'Photo deleted.');
  }
  res.redirect(req.body.back && String(req.body.back).startsWith('/admin/photos') ? req.body.back : '/admin/photos');
});

router.post('/photos/:id/move', (req, res) => {
  const catId = intOr(req.body.category, 0);
  moveRow('photos', req.params.id, req.body.dir === 'up' ? 'up' : 'down', catId ? { where: 'category_id = ?', params: [catId], orderBy: PHOTO_ORDER } : { orderBy: PHOTO_ORDER });
  res.redirect(req.body.back && String(req.body.back).startsWith('/admin/photos') ? req.body.back : '/admin/photos');
});

// ---------------- Categories ----------------
function uniqueSlug(name, ignoreId = 0) {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; db.prepare('SELECT 1 FROM categories WHERE slug = ? AND id != ?').get(slug, ignoreId); i += 1) slug = `${base}-${i}`;
  return slug;
}

router.get('/categories', (req, res) => {
  const categories = db.prepare('SELECT c.*, (SELECT COUNT(*) FROM photos p WHERE p.category_id = c.id) AS total FROM categories c ORDER BY sort_order, id').all();
  res.render('admin/categories', { title: 'Gallery Categories', section: 'categories', categories });
});

router.post('/categories', (req, res) => {
  const name = str(req.body.name, 60);
  if (!name) { flash(req, 'error', 'Please enter a category name.'); return res.redirect('/admin/categories'); }
  db.prepare('INSERT INTO categories (name, slug, sort_order) VALUES (?, ?, ?)').run(name, uniqueSlug(name), nextOrder('categories'));
  flash(req, 'success', 'Category added.');
  res.redirect('/admin/categories');
});

router.post('/categories/:id', (req, res) => {
  const name = str(req.body.name, 60);
  if (!name) { flash(req, 'error', 'Please enter a category name.'); return res.redirect('/admin/categories'); }
  db.prepare('UPDATE categories SET name = ?, slug = ? WHERE id = ?').run(name, uniqueSlug(name, Number(req.params.id)), Number(req.params.id));
  flash(req, 'success', 'Category renamed.');
  res.redirect('/admin/categories');
});

router.post('/categories/:id/delete', (req, res) => {
  // photos in the deleted category are kept (they become "Uncategorised")
  db.prepare('DELETE FROM categories WHERE id = ?').run(Number(req.params.id));
  flash(req, 'success', 'Category deleted. Its photos were kept and are now uncategorised.');
  res.redirect('/admin/categories');
});

router.post('/categories/:id/move', (req, res) => {
  moveRow('categories', req.params.id, req.body.dir === 'up' ? 'up' : 'down');
  res.redirect('/admin/categories');
});

module.exports = router;
