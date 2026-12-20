// A tiny session store that keeps login sessions in the SQLite database
// (so people stay logged in after a server restart).
const session = require('express-session');
const db = require('../db');

class SqliteStore extends session.Store {
  constructor() {
    super();
    this.get_ = db.prepare('SELECT data FROM sessions WHERE sid = ? AND expires > ?');
    this.set_ = db.prepare('INSERT INTO sessions (sid, data, expires) VALUES (?, ?, ?) ON CONFLICT(sid) DO UPDATE SET data = excluded.data, expires = excluded.expires');
    this.del_ = db.prepare('DELETE FROM sessions WHERE sid = ?');
    this.touch_ = db.prepare('UPDATE sessions SET expires = ? WHERE sid = ?');
    // remove expired sessions every 30 minutes
    this.timer = setInterval(() => db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now()), 30 * 60 * 1000);
    this.timer.unref();
  }
  expiry(sess) {
    return sess.cookie && sess.cookie.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + 24 * 3600 * 1000;
  }
  get(sid, cb) {
    try {
      const row = this.get_.get(sid, Date.now());
      cb(null, row ? JSON.parse(row.data) : null);
    } catch (e) { cb(e); }
  }
  set(sid, sess, cb) {
    try { this.set_.run(sid, JSON.stringify(sess), this.expiry(sess)); cb && cb(null); } catch (e) { cb && cb(e); }
  }
  destroy(sid, cb) {
    try { this.del_.run(sid); cb && cb(null); } catch (e) { cb && cb(e); }
  }
  touch(sid, sess, cb) {
    try { this.touch_.run(this.expiry(sess), sid); cb && cb(null); } catch (e) { cb && cb(e); }
  }
}

module.exports = SqliteStore;
