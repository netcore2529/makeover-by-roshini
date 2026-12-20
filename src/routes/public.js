// Public pages: Home, About, Services, Gallery, Contact (+ sitemap/robots).
const express = require('express');
const db = require('../db');
const config = require('../config');

const router = express.Router();

router.get('/', (req, res) => {
  const services = db.prepare('SELECT * FROM services WHERE active = 1 ORDER BY sort_order, id LIMIT 6').all();
  const featured = db.prepare(`SELECT p.*, c.name AS category FROM photos p LEFT JOIN categories c ON c.id = p.category_id WHERE p.featured = 1 ORDER BY p.sort_order, p.id DESC LIMIT 8`).all();
  const testimonials = db.prepare('SELECT * FROM testimonials WHERE active = 1 ORDER BY sort_order, id DESC LIMIT 9').all();
  const offers = db.prepare('SELECT * FROM offers WHERE active = 1 ORDER BY sort_order, id').all();
  res.render('index', { title: res.locals.site.site_name, metaDescription: res.locals.site.seo_description, services, featured, testimonials, offers });
});

router.get('/about', (req, res) => {
  res.render('about', { title: 'About Us', metaDescription: res.locals.site.about_intro });
});

router.get('/services', (req, res) => {
  const services = db.prepare('SELECT * FROM services WHERE active = 1 ORDER BY sort_order, id').all();
  res.render('services', { title: 'Our Services', metaDescription: `Makeup, hair and beauty services by ${res.locals.site.site_name}.`, services });
});

router.get('/gallery', (req, res) => {
  const photos = db.prepare(`SELECT p.*, c.name AS category, c.slug AS category_slug FROM photos p LEFT JOIN categories c ON c.id = p.category_id ORDER BY p.sort_order, p.id DESC`).all();
  // only show filter buttons for categories that actually contain photos
  const categories = db.prepare(`SELECT c.name, c.slug, COUNT(p.id) AS total FROM categories c JOIN photos p ON p.category_id = c.id GROUP BY c.id ORDER BY c.sort_order, c.id`).all();
  res.render('gallery', { title: 'Gallery', metaDescription: `Our makeup and hairstyle work - ${res.locals.site.site_name}.`, photos, categories, active: String(req.query.category || '') });
});

router.get('/contact', (req, res) => {
  res.render('contact', { title: 'Contact Us', metaDescription: `Contact ${res.locals.site.site_name} - call, WhatsApp, email or visit.` });
});

router.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(`User-agent: *\nDisallow: /admin\nDisallow: /api\nSitemap: ${res.locals.baseUrl}/sitemap.xml\n`);
});

router.get('/sitemap.xml', (req, res) => {
  const base = res.locals.baseUrl;
  const urls = ['/', '/enquiry', '/about', '/services', '/gallery', '/contact'];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${base}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
});

module.exports = router;
