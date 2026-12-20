// ---------------------------------------------------------------------------
// mailer.js  -  sends the two enquiry emails (to the business owner and a
// thank-you acknowledgement to the customer) using any SMTP service
// (Gmail, Brevo, SendGrid SMTP, Resend SMTP, your hosting mail ...).
// SMTP login details come from the .env file - never from the browser.
// ---------------------------------------------------------------------------
const nodemailer = require('nodemailer');
const config = require('../config');
const { escapeHtml: h, formatDate, formatTime } = require('./util');

let transporter = null;
function getTransporter() {
  if (!config.smtp.configured) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 20000,
    });
  }
  return transporter;
}

function fromAddress(site) {
  return config.smtp.from || `"${site.site_name}" <${config.smtp.user}>`;
}

/** Sends one email. Never throws - returns 'sent', 'not_configured' or 'failed'. */
async function send(message) {
  const t = getTransporter();
  if (!t) {
    console.warn('[mail] SMTP is not configured - email NOT sent:', message.subject);
    return 'not_configured';
  }
  try {
    await t.sendMail(message);
    return 'sent';
  } catch (err) {
    console.error('[mail] sending failed:', err.message);
    return 'failed';
  }
}

/** Checks the SMTP login works (used by "npm run test-email" and the admin button). */
async function verify() {
  const t = getTransporter();
  if (!t) return { ok: false, error: 'SMTP is not configured in the .env file.' };
  try {
    await t.verify();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

const wrap = (inner, site) => `
<div style="background:#fbeee9;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#3a2a2a">
  <div style="max-width:600px;margin:auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #ecd9c8">
    <div style="background:linear-gradient(135deg,#b76e79,#d9b382);padding:22px 28px;color:#fff">
      <div style="font-size:22px;font-weight:bold;letter-spacing:.5px">${h(site.site_name)}</div>
      <div style="font-size:13px;opacity:.9">${h(site.tagline)}</div>
    </div>
    <div style="padding:26px 28px;font-size:15px;line-height:1.6">${inner}</div>
  </div>
</div>`;

const row = (label, value) => `<tr><td style="padding:8px 12px;background:#fdf6f1;font-weight:bold;width:38%;border-bottom:1px solid #f1e3d8">${h(label)}</td><td style="padding:8px 12px;border-bottom:1px solid #f1e3d8">${h(value) || '-'}</td></tr>`;

function detailRows(e) {
  const type = e.event_type === 'Others' && e.event_type_other ? `Others - ${e.event_type_other}` : e.event_type;
  return [
    row('Reference', e.ref), row('Customer name', e.name), row('Mobile number', e.phone), row('Email', e.email),
    row('Event name', e.event_name), row('Event type / service', type),
    row('Event date', formatDate(e.event_date)), row('Event time', formatTime(e.event_time)),
    row('Location', e.location), row('Additional details', e.message),
  ].join('');
}

/** Email to the business owner with every detail the customer entered. */
async function sendOwnerNotification(e, site, adminUrl) {
  const html = wrap(`
    <h2 style="margin:0 0 6px;color:#9c4f5c">New enquiry received</h2>
    <p style="margin:0 0 16px">A customer has just submitted the appointment form.</p>
    <table style="border-collapse:collapse;width:100%;font-size:14px">${detailRows(e)}</table>
    <p style="margin-top:20px">Reply to this email to answer the customer directly, or open the
    <a href="${h(adminUrl)}" style="color:#9c4f5c">admin dashboard</a> to update the status.</p>`, site);
  const text = `New enquiry ${e.ref}\n\nName: ${e.name}\nMobile: ${e.phone}\nEmail: ${e.email}\nEvent: ${e.event_name}\nType: ${e.event_type} ${e.event_type_other}\nDate: ${formatDate(e.event_date)} ${formatTime(e.event_time)}\nLocation: ${e.location}\nDetails: ${e.message}\n\nDashboard: ${adminUrl}`;
  return send({
    from: fromAddress(site), to: site.notifyEmail, replyTo: e.email,
    subject: `New enquiry: ${e.event_type} on ${formatDate(e.event_date)} - ${e.name}`, text, html,
  });
}

/** Thank-you / acknowledgement email to the customer. */
async function sendCustomerAcknowledgement(e, site) {
  const contact = [site.phoneDisplay && `Phone: ${h(site.phoneDisplay)}`, site.whatsappHref && `WhatsApp: ${h(site.whatsappDisplay)}`, site.email && `Email: ${h(site.email)}`].filter(Boolean).join('<br>');
  const html = wrap(`
    <h2 style="margin:0 0 8px;color:#9c4f5c">${h(site.thank_you_title)}</h2>
    <p>Dear ${h(e.name)},</p>
    <p>Thank you for your enquiry. We have received the details below and will contact you very soon to plan your look.</p>
    <table style="border-collapse:collapse;width:100%;font-size:14px">${detailRows(e)}</table>
    <p style="margin-top:20px">This is an acknowledgement only - your booking is confirmed once our team speaks with you.</p>
    <p>${contact}</p>
    <p style="font-style:italic;color:#9c4f5c">${h(site.thank_you_tagline)}</p>`, site);
  const text = `Dear ${e.name},\n\nThank you for your enquiry (ref ${e.ref}). We will contact you soon.\nThis is an acknowledgement only - your booking is confirmed once our team speaks with you.\n\n${site.site_name}\n${site.phoneDisplay || ''}\n${site.email || ''}`;
  return send({ from: fromAddress(site), to: e.email, replyTo: site.notifyEmail, subject: `We received your enquiry - ${site.site_name}`, text, html });
}

async function sendTestEmail(to, site) {
  return send({
    from: fromAddress(site), to, subject: `Test email from ${site.site_name} website`,
    text: 'Great news - your website can send email. Enquiry notifications will arrive at this address.',
    html: wrap('<h2 style="margin:0 0 8px;color:#9c4f5c">Email is working</h2><p>Your website can send email. New enquiry notifications will arrive at this address.</p>', site),
  });
}

module.exports = { verify, sendOwnerNotification, sendCustomerAcknowledgement, sendTestEmail, isConfigured: () => config.smtp.configured };
