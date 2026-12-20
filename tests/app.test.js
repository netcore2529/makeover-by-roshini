// Automated end-to-end tests.  Run with:  npm test
// They start a temporary copy of the website (separate database) and a fake
// email server, then act like a visitor and like an admin.
const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { startApp, startFakeSmtp, Client, until } = require('./helpers');

const future = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
const goodEnquiry = (over = {}) => ({
  name: 'Priya Sharma', phone: '9876543210', email: 'priya@example.com', event_name: 'Priya Wedding',
  event_date: future(30), event_time: '10:30', event_type: 'Bridal Makeup', event_type_other: '', location: 'Hyderabad', message: 'Two bridesmaids too', website: '', ...over,
});

describe('Makeover by Roshini website', () => {
  let app; let smtp; let admin;

  before(async () => {
    smtp = await startFakeSmtp();
    app = await startApp({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtp.port), SMTP_SECURE: 'false', SMTP_USER: 'info@example.com', SMTP_PASS: 'secret', MAIL_FROM: '"Makeover by Roshini" <info@example.com>' });
    admin = new Client(app.base);
  });
  after(async () => { app.stop(); await smtp.close(); });

  test('public pages load with the real business details', async () => {
    const c = new Client(app.base);
    for (const p of ['/', '/enquiry', '/about', '/services', '/gallery', '/contact', '/robots.txt', '/sitemap.xml']) {
      const r = await c.get(p);
      assert.equal(r.status, 200, `${p} should load`);
    }
    const contact = (await c.get('/contact')).text_;
    assert.match(contact, /tel:\+918050262009/);
    assert.match(contact, /https:\/\/wa\.me\/918050262009/);
    assert.match(contact, /mailto:info\.makeoverbyroshini@gmail\.com/);
    assert.doesNotMatch(contact, /instagram\.com/, 'Instagram is blank so it must be hidden');
    const home = (await c.get('/')).text_;
    assert.match(home, /href="\/enquiry#book"/);
    assert.match(home, /href="\/gallery"/);
    assert.match(home, /id="chat-toggle"/, 'chatbot icon is on the page');
    assert.equal((await c.get('/does-not-exist')).status, 404);
  });

  test('admin area is protected', async () => {
    const c = new Client(app.base);
    const r = await c.get('/admin');
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/admin/login');
    const post = await c.post('/admin/settings/business', { site_name: 'Hacked' });
    assert.equal(post.status, 403, 'POST without CSRF token is refused');
  });

  test('enquiry form validates on the server', async () => {
    const c = new Client(app.base);
    const t = await c.tokens('/enquiry');
    const r = await c.post('/enquiry', { _csrf: t.csrf, form_token: t.formToken, ...goodEnquiry({ phone: '12345', email: 'bad', event_date: '2020-01-01', event_type: 'Others', event_type_other: '' }) });
    assert.equal(r.status, 422);
    assert.match(r.text_, /valid mobile number/);
    assert.match(r.text_, /valid email address/);
    assert.match(r.text_, /cannot be in the past/);
    assert.match(r.text_, /tell us which event or service/i);
  });

  test('enquiry is saved, both emails are sent, duplicates are blocked', async () => {
    const c = new Client(app.base);
    const t = await c.tokens('/enquiry?service=bridal-makeup');
    assert.match(t.html, /<option value="Bridal Makeup" selected>/, 'service from Book Now is pre-selected');
    const body = { _csrf: t.csrf, form_token: t.formToken, ...goodEnquiry() };
    const r = await c.post('/enquiry', body);
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/enquiry/thank-you');
    const thanks = await c.get('/enquiry/thank-you');
    assert.match(thanks.text_, /Thank You for Choosing Us!/);
    assert.match(thanks.text_, /Stay Beautiful, Stay Special!/);
    assert.match(thanks.text_, /MBR-\d{6}-[0-9A-F]{4}/);

    // pressing submit again with the same token (double click) does not create a second record
    const again = await c.post('/enquiry', body);
    assert.equal(again.status, 302);
    // a brand-new form with identical details within 24h is a duplicate too
    const t2 = await c.tokens('/enquiry');
    await c.post('/enquiry', { _csrf: t2.csrf, form_token: t2.formToken, ...goodEnquiry() });

    assert.ok(await until(() => smtp.mails.length >= 2), 'two emails should arrive');
    await new Promise((r) => setTimeout(r, 400));
    assert.equal(smtp.mails.length, 2, 'duplicates must not send more emails');
    const toOwner = smtp.mails.find((m) => m.to.includes('info.makeoverbyroshini@gmail.com'));
    const toCustomer = smtp.mails.find((m) => m.to.includes('priya@example.com'));
    assert.ok(toOwner && toCustomer);
    assert.match(toOwner.raw, /New enquiry/);
    assert.match(toOwner.raw, /Priya Wedding/);
    assert.match(toCustomer.raw, /We received your enquiry/);
  });

  test('"Others" event type stores the specified text; honeypot and bad CSRF are rejected', async () => {
    const c = new Client(app.base);
    const t = await c.tokens('/enquiry');
    const r = await c.post('/enquiry', { _csrf: t.csrf, form_token: t.formToken, ...goodEnquiry({ phone: '9123456780', event_type: 'Others', event_type_other: 'Mehendi function' }) });
    assert.equal(r.status, 302);
    const t2 = await c.tokens('/enquiry');
    const bot = await c.post('/enquiry', { _csrf: t2.csrf, form_token: t2.formToken, ...goodEnquiry({ phone: '9000000001', website: 'http://spam.example' }) });
    assert.equal(bot.status, 302);
    const noCsrf = await c.post('/enquiry', { form_token: t2.formToken, ...goodEnquiry() });
    assert.equal(noCsrf.status, 403);
  });

  test('admin login: wrong password fails, right password works', async () => {
    const bad = await new Client(app.base).login('owner@example.com', 'wrong-password-1');
    assert.equal(bad.status, 401);
    assert.match(bad.text_, /Incorrect email or password/);
    const ok = await admin.login('owner@example.com', 'OwnerPass12345');
    assert.equal(ok.status, 302);
    assert.equal(ok.headers.get('location'), '/admin');
    const dash = await admin.get('/admin');
    assert.equal(dash.status, 200);
    assert.match(dash.text_, /Latest enquiries/);
    assert.match(dash.text_, /Priya Sharma/);
  });

  test('admin can manage enquiries and export CSV', async () => {
    const list = await admin.get('/admin/enquiries');
    assert.match(list.text_, /Priya Sharma/);
    assert.match(list.text_, /Mehendi function/);
    assert.equal((list.text_.match(/Priya Sharma/g) || []).length >= 1, true);
    const id = /\/admin\/enquiries\/(\d+)"/.exec(list.text_)[1];
    const { csrf } = await admin.tokens(`/admin/enquiries/${id}`);
    const upd = await admin.post(`/admin/enquiries/${id}/status`, { _csrf: csrf, status: 'Confirmed', note: 'Advance paid' });
    assert.equal(upd.status, 302);
    const detail = await admin.get(`/admin/enquiries/${id}`);
    assert.match(detail.text_, /Confirmed/);
    assert.match(detail.text_, /Advance paid/);
    const filtered = await admin.get('/admin/enquiries?status=Confirmed');
    assert.match(filtered.text_, /1 enquiry found/);
    const csv = await admin.get('/admin/enquiries/export.csv');
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.match(csv.text_, /Customer name/);
    assert.match(csv.text_, /Priya Sharma/);
    const del = await admin.post(`/admin/enquiries/${id}/delete`, { _csrf: csrf });
    assert.equal(del.status, 302);
    assert.doesNotMatch((await admin.get(`/admin/enquiries/${id}`)).text_ || '', /Advance paid/);
  });

  test('admin edits contact details and they show on the website', async () => {
    const { csrf } = await admin.tokens('/admin/settings/business');
    const page = await admin.get('/admin/settings/business');
    assert.match(page.text_, /8050262009/);
    const bad = await admin.post('/admin/settings/business', { _csrf: csrf, site_name: 'Makeover by Roshini', google_review_url: 'javascript:alert(1)', email: 'info.makeoverbyroshini@gmail.com' });
    assert.equal(bad.status, 422);
    const save = await admin.post('/admin/settings/business', {
      _csrf: csrf, site_name: 'Makeover by Roshini', tagline: 'Hair \u2022 Makeup \u2022 Beauty', phone: '+91 98765 43210', whatsapp: '+91 98765 43210', default_country_code: '91',
      email: 'info.makeoverbyroshini@gmail.com', notify_email: '', instagram_username: '@makeoverbyroshini', instagram_url: '', facebook_url: '', youtube_url: '', pinterest_url: '',
      address: 'Banjara Hills, Hyderabad', business_hours: '', google_maps_url: 'https://maps.google.com/?q=test', google_maps_embed_url: '', google_review_url: 'https://g.page/r/test/review',
    });
    assert.equal(save.status, 302);
    const contact = (await new Client(app.base).get('/contact')).text_;
    assert.match(contact, /tel:\+919876543210/);
    assert.match(contact, /instagram\.com\/makeoverbyroshini/);
    assert.match(contact, /Banjara Hills/);
    assert.match(contact, /https:\/\/g\.page\/r\/test\/review/);
    assert.match(contact, /Write a Review/);
  });

  test('admin adds, edits and deletes a service; it appears in the form', async () => {
    const { csrf } = await admin.tokens('/admin/services/new');
    const fd = new FormData();
    fd.set('name', 'Engagement Makeup'); fd.set('description', 'Soft glam for engagements'); fd.set('price_text', 'From Rs. 4,000'); fd.set('active', '1');
    const add = await admin.req('POST', `/admin/services?_csrf=${csrf}`, { body: fd });
    assert.equal(add.status, 302);
    const pub = (await new Client(app.base).get('/services')).text_;
    assert.match(pub, /Engagement Makeup/);
    assert.match(pub, /From Rs\. 4,000/);
    assert.match(pub, /enquiry\?service=engagement-makeup#book/);
    assert.match((await new Client(app.base).get('/enquiry')).text_, /<option value="Engagement Makeup"/);
    const list = (await admin.get('/admin/services')).text_;
    const id = /\/admin\/services\/(\d+)"[^>]*>Edit<\/a>/.exec(list.split('Engagement Makeup')[1])[1];
    const del = await admin.post(`/admin/services/${id}/delete`, { _csrf: csrf });
    assert.equal(del.status, 302);
    assert.doesNotMatch((await new Client(app.base).get('/services')).text_, /Engagement Makeup/);
  });

  test('admin uploads photos (multiple), they show in gallery + home, then delete', async () => {
    const png = await sharp({ create: { width: 900, height: 700, channels: 3, background: '#d98ca0' } }).png().toBuffer();
    const { csrf } = await admin.tokens('/admin/photos');
    const fd = new FormData();
    fd.append('photos', new Blob([png], { type: 'image/png' }), 'one.png');
    fd.append('photos', new Blob([png], { type: 'image/png' }), 'two.png');
    fd.append('photos', new Blob(['not an image'], { type: 'image/png' }), 'fake.png');
    fd.set('category_id', '1'); fd.set('featured', '1');
    const up = await admin.req('POST', `/admin/photos/upload?_csrf=${csrf}`, { body: fd });
    assert.equal(up.status, 302);
    const page = (await admin.get('/admin/photos')).text_;
    assert.match(page, /2 photos uploaded/);
    assert.match(page, /fake\.png/, 'the fake image is reported as failed');
    const gallery = (await new Client(app.base).get('/gallery')).text_;
    assert.equal((gallery.match(/class="photo js-lightbox"/g) || []).length, 2);
    assert.match(gallery, /data-filter="bridal-makeup"/);
    const home = (await new Client(app.base).get('/')).text_;
    assert.match(home, /Featured Looks/);
    const img = /src="(\/uploads\/[a-f0-9]+-thumb\.webp)"/.exec(gallery)[1];
    const file = await fetch(app.base + img);
    assert.equal(file.status, 200);
    assert.equal(file.headers.get('content-type'), 'image/webp');
    const ids = [...page.matchAll(/\/admin\/photos\/(\d+)\/delete/g)].map((m) => m[1]);
    for (const id of ids) await admin.post(`/admin/photos/${id}/delete`, { _csrf: csrf });
    assert.equal((await fetch(app.base + img)).status, 404, 'file is removed from disk');
    assert.doesNotMatch((await new Client(app.base).get('/gallery')).text_, /js-lightbox/);
  });

  test('admin users: roles and permissions are enforced', async () => {
    const { csrf } = await admin.tokens('/admin/users/new');
    const weak = await admin.post('/admin/users', { _csrf: csrf, name: 'Helper', email: 'helper@example.com', password: 'short', role: 'editor', permissions: ['gallery'] });
    assert.equal(weak.status, 422);
    const ok = await admin.post('/admin/users', { _csrf: csrf, name: 'Helper', email: 'helper@example.com', password: 'HelperPass1234', role: 'staff', permissions: ['enquiries'] });
    assert.equal(ok.status, 302);
    const helper = new Client(app.base);
    assert.equal((await helper.login('helper@example.com', 'HelperPass1234')).status, 302);
    assert.equal((await helper.get('/admin/enquiries')).status, 200);
    assert.equal((await helper.get('/admin/services')).status, 403);
    assert.equal((await helper.get('/admin/users')).status, 403);
    assert.equal((await helper.get('/admin/settings/business')).status, 403);
    // owner disables the helper -> they are logged out immediately
    const list = (await admin.get('/admin/users')).text_;
    const helperRow = list.split('<tr>').find((r) => r.includes('helper@example.com'));
    const helperId = /\/admin\/users\/(\d+)\/delete/.exec(helperRow)[1];
    const del = await admin.post(`/admin/users/${helperId}/delete`, { _csrf: csrf });
    assert.equal(del.status, 302);
    assert.equal((await helper.get('/admin/enquiries')).status, 302, 'deleted user is logged out');
    // owner cannot delete themselves
    const me = /\/admin\/users\/(\d+)\/delete/;
    assert.doesNotMatch((await admin.get('/admin/users')).text_.split('Test Owner')[1].split('</tr>')[0], me);
  });

  test('chatbot answers from verified info and never invents prices', async () => {
    const c = new Client(app.base);
    const hi = await c.req('POST', '/api/chat', { json: { message: 'hello' } });
    assert.equal(hi.status, 200);
    const price = JSON.parse((await c.req('POST', '/api/chat', { json: { message: 'What is the price for bridal makeup?' } })).text_);
    assert.match(price.reply, /do not have fixed prices/i);
    assert.doesNotMatch(price.reply, /Rs\.?|\u20B9|\$|INR/i, 'no invented price');
    const book = JSON.parse((await c.req('POST', '/api/chat', { json: { message: 'How do I book an appointment?' } })).text_);
    assert.match(book.reply, /Enquiry page/);
    assert.ok(book.actions.some((a) => a.url === '/enquiry#book'), 'offers a Book button');
    const svc = JSON.parse((await c.req('POST', '/api/chat', { json: { message: 'Which services do you offer?' } })).text_);
    assert.match(svc.reply, /Bridal Makeup/);
    const empty = await c.req('POST', '/api/chat', { json: { message: '   ' } });
    assert.equal(empty.status, 400);
  });

  test('account lockout after repeated wrong passwords', async () => {
    const c = new Client(app.base);
    for (let i = 0; i < 5; i += 1) await c.login('owner@example.com', `wrong-password-${i}`);
    const locked = await c.login('owner@example.com', 'OwnerPass12345');
    assert.equal(locked.status, 429);
    assert.match(locked.text_, /locked/i);
  });
});

describe('Rate limiting', () => {
  test('too many enquiries from one visitor are blocked', async () => {
    const app = await startApp({ RATE_LIMIT_MULTIPLIER: '1' });
    try {
      const c = new Client(app.base);
      let last;
      for (let i = 0; i < 8; i += 1) {
        const t = await c.tokens('/enquiry');
        last = await c.post('/enquiry', { _csrf: t.csrf, form_token: t.formToken, ...goodEnquiry({ phone: `98765432${10 + i}`, event_date: future(10 + i) }) });
      }
      assert.equal(last.status, 429);
    } finally { app.stop(); }
  });
});
