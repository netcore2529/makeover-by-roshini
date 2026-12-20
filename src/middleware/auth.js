// ---------------------------------------------------------------------------
// auth.js  -  decides whether a visitor is a logged-in admin and what they
// are allowed to do. Used only for /admin pages.
// ---------------------------------------------------------------------------
const db = require('../db');
const { userCan } = require('../permissions');

const getUser = db.prepare('SELECT id, name, email, role, permissions, active FROM users WHERE id = ?');

/** Looks up the logged-in user on every request (so a deactivated admin is logged out at once). */
function loadUser(req, res, next) {
  req.user = null;
  const id = req.session && req.session.userId;
  if (id) {
    const u = getUser.get(id);
    if (u && u.active) req.user = u;
    else delete req.session.userId;
  }
  res.locals.user = req.user;
  res.locals.can = (p) => userCan(req.user, p);
  next();
}

function requireLogin(req, res, next) {
  if (req.user) return next();
  if (req.method === 'GET') req.session.returnTo = req.originalUrl;
  return res.redirect('/admin/login');
}

/** Usage: router.use(requirePermission('services')) */
const requirePermission = (permission) => (req, res, next) => {
  if (userCan(req.user, permission)) return next();
  return res.status(403).render('admin/forbidden', { title: 'No permission', section: '' });
};

module.exports = { loadUser, requireLogin, requirePermission };
