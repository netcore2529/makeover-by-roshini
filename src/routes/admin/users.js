// ---------------------------------------------------------------------------
// admin/users.js  -  "users" permission: add, edit, delete admin users, reset
// passwords and assign roles/permissions.
//
// Safety rules enforced here:
//  - only an Owner can create/edit/delete Owners
//  - you cannot delete or deactivate yourself
//  - there must always be at least one active Owner
// ---------------------------------------------------------------------------
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../../db');
const { requirePermission } = require('../../middleware/auth');
const { PERMISSIONS, ROLES } = require('../../permissions');
const { EMAIL_RE } = require('../../lib/validators');
const { str } = require('../../lib/util');
const { wrap, flash, passwordProblem } = require('./helpers');

const router = express.Router();
router.use('/users', requirePermission('users'));

const isOwner = (u) => u.role === 'owner';
const activeOwners = () => db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'owner' AND active = 1").get().n;
const killSessions = (id) => db.prepare("DELETE FROM sessions WHERE json_extract(data, '$.userId') = ?").run(id);

function formView(res, { user, isNew, error = '', status = 200 }) {
  res.status(status).render('admin/user-form', { title: isNew ? 'Add Admin User' : `Edit ${user.name}`, section: 'users', u: user, isNew, error, PERMISSIONS, ROLES });
}

/** Reads role + permission tick-boxes from the form (non-owners cannot grant Owner). */
function readRole(req) {
  let role = str(req.body.role, 20);
  if (!ROLES[role] || (role === 'owner' && !isOwner(req.user))) role = 'admin';
  const ticked = [].concat(req.body.permissions || []).map(String).filter((p) => PERMISSIONS[p]);
  const permissions = role === 'owner' ? Object.keys(PERMISSIONS) : ticked;
  // only an owner may hand out the "users" permission
  const final = isOwner(req.user) ? permissions : permissions.filter((p) => p !== 'users');
  return { role, permissions: final.join(',') };
}

router.get('/users', (req, res) => {
  const users = db.prepare('SELECT * FROM users ORDER BY id').all();
  res.render('admin/users', { title: 'Admin Users', section: 'users', users, ROLES });
});

router.get('/users/new', (req, res) => formView(res, { user: { name: '', email: '', role: 'admin', permissions: ROLES.admin.permissions.join(','), active: 1 }, isNew: true }));

router.post('/users', wrap(async (req, res) => {
  const name = str(req.body.name, 80);
  const email = str(req.body.email, 150).toLowerCase();
  const password = String(req.body.password || '');
  const { role, permissions } = readRole(req);
  const draft = { name, email, role, permissions, active: 1 };
  const bad = (error) => formView(res, { user: draft, isNew: true, error, status: 422 });

  if (name.length < 2) return bad('Please enter the name.');
  if (!EMAIL_RE.test(email)) return bad('Please enter a valid email address.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return bad('An admin with this email already exists.');
  const problem = passwordProblem(password);
  if (problem) return bad(problem);

  db.prepare('INSERT INTO users (name, email, password_hash, role, permissions) VALUES (?, ?, ?, ?, ?)').run(name, email, await bcrypt.hash(password, 12), role, permissions);
  flash(req, 'success', `Admin user ${name} created. Share the password with them securely.`);
  return res.redirect('/admin/users');
}));

router.get('/users/:id', (req, res, next) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id));
  if (!user) return next();
  if (isOwner(user) && !isOwner(req.user)) return res.status(403).render('admin/forbidden', { title: 'No permission', section: 'users' });
  return formView(res, { user, isNew: false });
});

router.post('/users/:id', wrap(async (req, res, next) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id));
  if (!target) return next();
  if (isOwner(target) && !isOwner(req.user)) return res.status(403).render('admin/forbidden', { title: 'No permission', section: 'users' });

  const name = str(req.body.name, 80);
  const email = str(req.body.email, 150).toLowerCase();
  const password = String(req.body.password || '');
  const self = target.id === req.user.id;
  const { role, permissions } = readRole(req);
  const active = self ? 1 : str(req.body.active, 2) === '1' ? 1 : 0;
  const draft = { ...target, name, email, role, permissions, active };
  const bad = (error) => formView(res, { user: draft, isNew: false, error, status: 422 });

  if (name.length < 2) return bad('Please enter the name.');
  if (!EMAIL_RE.test(email)) return bad('Please enter a valid email address.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?').get(email, target.id)) return bad('Another admin already uses this email.');
  if (password) { const p = passwordProblem(password); if (p) return bad(p); }
  // never remove the last active owner
  if (isOwner(target) && (role !== 'owner' || !active) && activeOwners() <= 1) return bad('There must always be at least one active Owner.');
  // you cannot take away your own user-management access by accident
  const finalRole = self ? target.role : role;
  const finalPerms = self ? target.permissions : permissions;

  db.prepare('UPDATE users SET name = ?, email = ?, role = ?, permissions = ?, active = ? WHERE id = ?').run(name, email, finalRole, finalPerms, active, target.id);
  if (password) {
    db.prepare('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = 0 WHERE id = ?').run(await bcrypt.hash(password, 12), target.id);
    if (!self) killSessions(target.id); // force them to log in again with the new password
  }
  if (!active) killSessions(target.id);
  flash(req, 'success', `${name} was updated.${password ? ' The password was changed.' : ''}${self && (role !== target.role) ? ' (You cannot change your own role.)' : ''}`);
  return res.redirect('/admin/users');
}));

router.post('/users/:id/unlock', (req, res) => {
  db.prepare('UPDATE users SET failed_attempts = 0, locked_until = 0 WHERE id = ?').run(Number(req.params.id));
  flash(req, 'success', 'Account unlocked.');
  res.redirect('/admin/users');
});

router.post('/users/:id/delete', (req, res, next) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id));
  if (!target) return next();
  if (target.id === req.user.id) { flash(req, 'error', 'You cannot delete your own account.'); return res.redirect('/admin/users'); }
  if (isOwner(target) && !isOwner(req.user)) return res.status(403).render('admin/forbidden', { title: 'No permission', section: 'users' });
  if (isOwner(target) && target.active && activeOwners() <= 1) { flash(req, 'error', 'You cannot delete the last Owner.'); return res.redirect('/admin/users'); }
  killSessions(target.id);
  db.prepare('DELETE FROM users WHERE id = ?').run(target.id);
  flash(req, 'success', `${target.name} was deleted.`);
  return res.redirect('/admin/users');
});

module.exports = router;
