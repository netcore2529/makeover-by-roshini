// Small helpers shared by the admin route files.
const { upload } = require('../../lib/images');

/** Lets route functions be "async" without crashing the server on errors. */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Saves a one-time message to show after the next page loads. */
const flash = (req, type, text) => { req.session.flash = { type, text }; };

/** Password rules: at least 10 characters, with letters and numbers. */
function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Password must be at least 10 characters long.';
  if (pw.length > 100) return 'Password is too long (maximum 100 characters).';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain both letters and numbers.';
  return '';
}

/** Runs a multer upload middleware but turns upload errors into a friendly message + redirect. */
function safeUpload(mw, backUrl) {
  return (req, res, next) => mw(req, res, (err) => {
    if (!err) return next();
    flash(req, 'error', err.code === 'LIMIT_FILE_SIZE' ? 'One of the images is too large (maximum 8 MB each).' : err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT' ? 'Too many files selected (maximum 20 at a time).' : err.message);
    return res.redirect(typeof backUrl === 'function' ? backUrl(req) : backUrl);
  });
}

const intOr = (v, d = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };

module.exports = { wrap, flash, passwordProblem, safeUpload, upload, intOr };
