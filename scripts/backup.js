// Run:  npm run backup   -> copies the database and all uploaded photos into backups/<date-time>/
const fs = require('fs');
const path = require('path');
const db = require('../src/db');
const config = require('../src/config');

(async () => {
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const dir = path.join(config.root, 'backups', stamp);
  fs.mkdirSync(dir, { recursive: true });
  await db.backup(path.join(dir, 'app.db')); // safe copy even while the site is running
  fs.cpSync(config.uploadDir, path.join(dir, 'uploads'), { recursive: true });
  console.log(`\nBackup saved in: ${dir}\nCopy this folder somewhere safe (Google Drive, pen drive, another computer).\n`);
  process.exit(0);
})();
