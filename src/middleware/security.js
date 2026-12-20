// ---------------------------------------------------------------------------
// security.js  -  CSRF protection, rate limiting and secure browser headers.
// ---------------------------------------------------------------------------
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const config = require('../config');

/** Secure HTTP headers (blocks clickjacking, sniffing, and unknown scripts). */
const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'https://fonts.gstatic.com'],
      'img-src': ["'self'", 'data:', 'blob:'],
      'frame-src': ['https://www.google.com'],
      'connect-src': ["'self'"],
      'object-src': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
      'frame-ancestors': ["'self'"],
      'upgrade-insecure-requests': config.isProd ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
});

/**
 * CSRF protection: every form carries a secret token that is stored in the
 * visitor's session. A malicious website cannot know the token, so it cannot
 * make your browser submit forms on your behalf.
 */
function csrf(req, res, next) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
  res.locals.csrfToken = req.session.csrf;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const sent = String(req.get('x-csrf-token') || (req.body && req.body._csrf) || req.query._csrf || '');
  const a = Buffer.from(sent);
  const b = Buffer.from(req.session.csrf);
  if (a.length === b.length && crypto.timingSafeEqual(a, b)) return next();
  const err = new Error('Your session expired or the form was invalid. Please go back, refresh the page and try again.');
  err.status = 403;
  return next(err);
}

const tooMany = (message) => (req, res) => {
  res.status(429);
  if (req.accepts(['html', 'json']) === 'json' || req.path.startsWith('/api/')) return res.json({ error: message });
  return res.render('error', { title: 'Please slow down', message, status: 429 });
};

// RATE_LIMIT_MULTIPLIER is only used by the automated tests
const multiplier = Number(process.env.RATE_LIMIT_MULTIPLIER) || 1;
const make = (windowMs, limit, message) => rateLimit({ windowMs, limit: limit * multiplier, standardHeaders: 'draft-7', legacyHeaders: false, handler: tooMany(message) });

module.exports = {
  securityHeaders,
  csrf,
  // 10 login attempts per 15 minutes per visitor address
  loginLimiter: make(15 * 60 * 1000, 10, 'Too many login attempts. Please wait 15 minutes and try again.'),
  // 6 enquiries per hour per visitor address (stops spam floods)
  enquiryLimiter: make(60 * 60 * 1000, 6, 'You have sent several enquiries recently. Please wait a while, or contact us directly by phone or WhatsApp.'),
  // chatbot: 15 messages a minute, 150 a day
  chatLimiter: make(60 * 1000, 15, 'You are sending messages very quickly. Please wait a moment.'),
  chatDailyLimiter: make(24 * 60 * 60 * 1000, 150, 'Daily chat limit reached. Please contact us by WhatsApp or the enquiry form.'),
  // admin forms in general
  adminLimiter: make(60 * 1000, 240, 'Too many requests. Please wait a moment.'),
};
