// Run:  npm run test-email   -> checks your SMTP settings and sends a test message.
const mailer = require('../src/lib/mailer');
const settings = require('../src/lib/settings');
const config = require('../src/config');

(async () => {
  const site = settings.getAll();
  console.log(`\nSMTP host: ${config.smtp.host || '(not set)'}   user: ${config.smtp.user || '(not set)'}`);
  const check = await mailer.verify();
  if (!check.ok) { console.error(`\nFAILED: ${check.error}\nSee README step 8 (email) and the Troubleshooting section.\n`); process.exit(1); }
  console.log('Login to the email server works. Sending a test message to', site.notifyEmail, '...');
  const result = await mailer.sendTestEmail(site.notifyEmail, site);
  console.log(result === 'sent' ? `\nSUCCESS: test email sent to ${site.notifyEmail}. Check the inbox (and Spam).\n` : '\nThe message could not be sent. Check the details above.\n');
  process.exit(result === 'sent' ? 0 : 1);
})();
