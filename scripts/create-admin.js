// ---------------------------------------------------------------------------
// create-admin.js  -  creates the FIRST admin (Owner) account safely.
// Run:  npm run create-admin
// The password is typed in the terminal (hidden), hashed, and stored in the
// database. It is never written to any file.
// ---------------------------------------------------------------------------
const readline = require('readline');
const bcrypt = require('bcryptjs');
const db = require('../src/db');
const { ROLES } = require('../src/permissions');

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = function writeHidden(s) { if (s.includes(question)) rl.output.write(s); else rl.output.write(''); };
    }
    rl.question(question, (answer) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(answer.trim()); });
  });
}

(async () => {
  console.log('\n=== Create an Owner admin account ===\n');
  const existing = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (existing) console.log(`(There ${existing === 1 ? 'is' : 'are'} already ${existing} admin user(s). This will add another Owner.)\n`);

  const name = process.env.ADMIN_NAME || await ask('Your name: ');
  const email = (process.env.ADMIN_EMAIL || await ask('Email (used to log in): ')).toLowerCase();
  if (name.length < 2) { console.error('Name is too short.'); process.exit(1); }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { console.error('That email address does not look right.'); process.exit(1); }
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) { console.error('An admin with this email already exists.'); process.exit(1); }

  const password = process.env.ADMIN_PASSWORD || await ask('Password (min 10 characters, letters + numbers): ', { hidden: true });
  const confirm = process.env.ADMIN_PASSWORD || await ask('Type the password again: ', { hidden: true });
  if (password !== confirm) { console.error('The two passwords do not match.'); process.exit(1); }
  if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) { console.error('Password must be at least 10 characters and include letters and numbers.'); process.exit(1); }

  db.prepare('INSERT INTO users (name, email, password_hash, role, permissions) VALUES (?, ?, ?, ?, ?)')
    .run(name, email, bcrypt.hashSync(password, 12), 'owner', ROLES.owner.permissions.join(','));
  console.log(`\nDone! Owner account created for ${email}.\nStart the website with  npm start  and log in at  http://localhost:3000/admin\n`);
  process.exit(0);
})();
