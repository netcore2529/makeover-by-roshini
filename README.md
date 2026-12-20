# Makeover by Roshini - Website with Admin Dashboard

A complete, dynamic website for a makeup artist business. Visitors can see services and photos, send an appointment enquiry and chat with an assistant. **You (the owner) manage everything from a private Admin Dashboard - no coding needed after setup.**

> **New to websites? Read slowly, copy the commands exactly, and do one step at a time. Every step says what to type and what you should see.**

---

## 1. What is in this project?

| Part | What it does |
|---|---|
| **Public website** | Home, Enquiry (Book Your Appointment), About Us, Services, Gallery, Contact Us, footer, floating chatbot |
| **Admin Dashboard** (`/admin`) | Login, manage enquiries, services, photos, categories, logo/banner, phone/email/social links, page text, testimonials, offers, chatbot, admin users |
| **Database** | A single file (`data/app.db`) that stores everything. Nothing to install. |
| **Emails** | When a customer submits the form: an email to you + a thank-you email to the customer |
| **Chatbot** | Answers questions using ONLY the information you typed in the dashboard. It never invents prices or confirms bookings. |

Business details already filled in for you (you can change them anytime in the dashboard):
- Name: **Makeover by Roshini** - Tagline: Hair • Makeup • Beauty
- Phone / WhatsApp: **+91 80502 62009** - Email: **info.makeoverbyroshini@gmail.com**
- Logo and homepage banner: the two images you shared
- **Instagram, address, Google Maps link and Google review link are blank** - the website hides them until you add them in **Admin > Business & Contact** (so there are no dummy/broken buttons).

---

## 2. Technologies used (and why)

| Need | Technology | Why this one |
|---|---|---|
| Server | **Node.js + Express** | Simple and very popular |
| Pages | **EJS templates + plain CSS/JavaScript** | Easy to read, fast, good for Google (SEO) |
| Database | **SQLite** (`better-sqlite3`) | One file, no database server or account needed |
| Passwords | **bcrypt** (`bcryptjs`) | Passwords are never stored in readable form |
| Photos | **sharp** + **multer** | Checks every upload is a real image, shrinks it, makes thumbnails |
| Email | **Nodemailer** (any SMTP: Gmail, Brevo, etc.) | Works with the email account you already have |
| Security | **helmet**, **express-rate-limit**, own CSRF protection | Secure headers, spam/brute-force limits, form protection |
| Chatbot | **Claude (Anthropic API)** - optional | Smart replies. Without a key, a built-in helper answers from your data |

> **Why not Next.js + Supabase?** Your brief *suggested* them but allowed any suitable stack. For a beginner, this stack needs **no outside accounts, no database setup and runs with two commands**, and it has the same features. (Trade-off: it needs a host that keeps files on disk - see section 17.)

---

## 3. Folder structure

```
makeover-by-roshini/
├─ server.js                 <- START HERE: starts the website
├─ package.json              <- list of needed libraries + shortcut commands
├─ .env.example              <- copy to ".env" and fill in your secrets
├─ README.md                 <- this guide
├─ docs/CODE_EXPLAINED.md    <- what every file/function does
├─ data/                     <- the database file lives here (created automatically)
├─ uploads/                  <- photos you upload from the dashboard
├─ public/                   <- files the browser downloads
│   ├─ css/site.css          <- website colours and design
│   ├─ css/admin.css         <- dashboard design
│   ├─ js/                   <- small scripts (menu, gallery viewer, chatbot window)
│   └─ img/                  <- your logo + banner
├─ views/                    <- the page templates (HTML with small placeholders)
│   ├─ index.ejs, about.ejs, services.ejs, gallery.ejs, contact.ejs, enquiry.ejs ...
│   ├─ partials/             <- header + footer shared by all pages
│   └─ admin/                <- dashboard pages
├─ src/                      <- the "brain" of the website
│   ├─ config.js             <- reads .env
│   ├─ db.js                 <- creates database tables + starting data
│   ├─ settingsSchema.js     <- list of everything editable in the dashboard
│   ├─ permissions.js        <- admin roles and permissions
│   ├─ middleware/           <- security + login checks
│   ├─ lib/                  <- mailer, images, chatbot, validators ...
│   └─ routes/               <- what happens at each web address
│       └─ admin/            <- dashboard sections
├─ scripts/                  <- create-admin, test-email, backup
└─ tests/                    <- automatic tests (npm test)
```

---

## 4. What you need to install (one time)

1. **Node.js (LTS version, 20 or newer)** - download from <https://nodejs.org> and install with all default options.
   Check it worked: open a terminal and type `node -v` - you should see something like `v22.x.x`.
2. **A code editor** (optional but helpful): **Visual Studio Code** - <https://code.visualstudio.com>
3. **A terminal**:
   - Windows: open the project folder in File Explorer, click the address bar, type `cmd`, press Enter. (Or in VS Code: menu **Terminal > New Terminal**.)
   - Mac: VS Code terminal, or the Terminal app.

> Unzip the project to a simple folder, for example `C:\websites\makeover-by-roshini`. All commands below are typed **inside this folder** in the terminal.

---

## 5. Install the libraries

In the terminal, type:

```bash
npm install
```

Wait 1-3 minutes. You should see "added ... packages" and a new `node_modules` folder appears. (A few "notice" lines are normal.)

---

## 6. Set up the `.env` file (your secrets)

1. In the project folder, **copy** the file `.env.example` and name the copy **`.env`** (exactly - starts with a dot).
   - Windows terminal: `copy .env.example .env`   - Mac/Linux: `cp .env.example .env`
2. Open `.env` in VS Code. The important lines:

| Line | What to put |
|---|---|
| `PORT` | Leave `3000` |
| `NODE_ENV` | `development` on your computer, `production` when online |
| `SITE_URL` | `http://localhost:3000` now. Your real address (e.g. `https://makeoverbyroshini.com`) when online |
| `TRUST_PROXY` | `0` on your computer. `1` when online behind Nginx / Render / Railway |
| `SESSION_SECRET` | Leave empty - a strong secret is created automatically. (Or paste your own 48+ character random text.) |
| `SMTP_*`, `MAIL_FROM` | Your email sending details - see step 8 |
| `ANTHROPIC_API_KEY` | Optional AI key - see step 9 |

**Never share `.env` or upload it to GitHub.** (It is already excluded by `.gitignore`.) Nothing secret is ever put in the website's browser code.

---

## 7. Database (nothing to connect!)

The database is a file named `data/app.db`. It is **created automatically** the first time you start the website, with all tables and starting data (the 11 services, 10 gallery categories, text for each page).

- You do **not** install or configure a database server.
- To look inside (optional): install the free **DB Browser for SQLite** and open `data/app.db`. Please do not edit it by hand - use the dashboard.
- **Backup** = the `data` folder + the `uploads` folder (see section 11 "Backup & recovery").

---

## 8. Set up email notifications

You need email so that (a) you get a message for every new enquiry and (b) customers get a thank-you email. The enquiry is **always saved** in the dashboard even if email fails.

### Option A - Gmail (easiest, free)
Use the Gmail account `info.makeoverbyroshini@gmail.com`:
1. Sign in to that Gmail account in a browser > **Manage your Google Account** > **Security**.
2. Turn on **2-Step Verification** (required).
3. Search "**App passwords**" in the Google account search bar > create one (name it "Website"). Google shows a **16-letter password** - copy it (remove spaces).
4. In `.env` set:
```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=info.makeoverbyroshini@gmail.com
SMTP_PASS=abcdefghijklmnop        <- your 16-letter app password
MAIL_FROM="Makeover by Roshini" <info.makeoverbyroshini@gmail.com>
```
5. **Test it:** stop the website (Ctrl+C) and run
```bash
npm run test-email
```
You should see `SUCCESS: test email sent`. Check the inbox (and Spam).
Later you can also press **"Send a test email"** on the dashboard home page.

### Option B - a mail service (better for lots of emails)
Services like **Brevo**, **SendGrid** or **Resend** give you SMTP details (host, port, username, password). Put them in the same `SMTP_*` lines. Use an address on your own domain in `MAIL_FROM` for best delivery.

> Where do enquiry emails go? To **Business & Contact > "Send new-enquiry emails to"**; if that is blank, to your public email address.

---

## 9. Set up the AI chatbot (optional)

- **Works already, with no key:** a built-in helper answers about services, booking, location, contact, offers and your FAQs.
- **For smarter, natural answers:** get an API key from <https://console.anthropic.com> (needs billing; each chat costs a tiny amount) and put it in `.env`:
```
ANTHROPIC_API_KEY=sk-ant-.....
CHATBOT_MODEL=claude-haiku-5-5
```
Restart the website. The dashboard home shows "AI chatbot: AI mode".
- **The key stays on the server.** The visitor's browser only talks to your website (`/api/chat`).
- **Safety built in:** the AI is told to use only your verified details, never invent prices/availability, and never say a booking is confirmed. If the AI service is down, the built-in helper answers instead.
- **Cost protection:** each visitor is limited to 15 messages per minute and 150 per day.
- Teach the chatbot in **Admin > Services** (description + "Price to show"), **Chatbot FAQs**, **Offers** and **AI Chatbot > Extra verified information**. If something is not written there, the chatbot says it does not know and points to WhatsApp / the form.
- Turn the chatbot off any time: **Admin > AI Chatbot > untick "Show the chatbot"**.

---

## 10. Run the website on your computer

```bash
npm start
```
You should see:
```
Website running:  http://localhost:3000
Admin login:      http://localhost:3000/admin
```
Open <http://localhost:3000> in your browser. To stop: click the terminal and press **Ctrl + C**.

(While editing code, `npm run dev` restarts automatically when you save a file.)

---

## 11. Create the first admin account (securely)

Stop the website if it is running (Ctrl+C), then:

```bash
npm run create-admin
```
It asks for your name, email and a password (typing is hidden). The password must be **at least 10 characters with letters and numbers**. You will see "Owner account created".

- The password is stored **only as a scrambled hash** in the database - never in a file.
- There is no default/demo password anywhere in the project.
- Forgot the password? Run `npm run create-admin` again to add a new Owner, log in, and delete the old user.

### Backup & recovery (important!)
- **Back up weekly** - and before big changes: `npm run backup` creates a folder `backups/<date-time>/` with the database and all photos. Copy it to Google Drive / a pen drive.
- **Restore:** stop the website, put `app.db` back into `data/` and the photos back into `uploads/`, start again.
- Keep a private copy of your `.env` file (in a password manager).
- Hosting companies' "snapshot/backup" options are an extra safety net.

---

## 12. Open the Admin Dashboard

1. Run `npm start`.
2. Go to <http://localhost:3000/admin> (online: `https://your-domain/admin`).
3. Log in. The **Dashboard** shows new enquiries, system status (email/chatbot) and a "Finish setting up" checklist.

Left menu: **Enquiries - Services - Photos - Photo Categories - Business & Contact - Logo & Banner - Page Content - Testimonials - Offers - AI Chatbot - Chatbot FAQs - Admin Users - My Account**.

Security you get: login lock after 5 wrong passwords (15 minutes), session cookie not readable by scripts, every form protected from forgery, automatic logout of removed users, and each admin only sees the sections they are allowed.

---

## 13. Add and delete gallery photos

**Add:** Admin > **Photos** > under "Upload photos" click **Choose Files**, select one or many photos (JPG, JPEG, PNG, WEBP; up to 8 MB each, 20 at once), pick a **Category**, optionally tick **Show on the home page**, click **Upload**. They appear on the website immediately. (Photos are automatically optimised and thumbnails are made.)

**Edit:** under each photo change *Title*, *Description*, *Category*, or tick/untick *Show on home page*, then **Save**.
**Reorder:** use the **<-** and **->** buttons (the order matches the website).
**Delete:** click **Delete** under the photo and confirm. The file is removed from the server too.
**Categories:** Admin > **Photo Categories** to add, rename, reorder or delete categories. A filter button appears on the Gallery page once a category contains photos.

---

## 14. Add and delete services

Admin > **Services**
- **Add:** **+ Add new service** > name, description, optional *price to show*, optional image > **Add service**. It instantly appears on the Services page, home page, footer, the booking-form dropdown and in the chatbot's knowledge.
- **Edit / change name / image:** click **Edit**.
- **Hide without deleting:** click the green **Visible** label to switch it to **Hidden**.
- **Reorder:** **up/down** arrows. **Delete:** **Delete** + confirm.
- The service marked *catch-all "Others"* is the "Other Makeup Services" card. Its **Book Now** button selects **Others** and the form then asks the customer to specify.

---

## 15. Change phone numbers, email, social links, logo and text

| To change... | Go to |
|---|---|
| Business name, tagline, address, working hours | **Business & Contact** |
| Phone, WhatsApp, email, Instagram username/URL, Facebook, YouTube, Pinterest, Google Maps link, Google review link | **Business & Contact** |
| Logo, homepage banner photo, About Us photo | **Logo & Banner** |
| Headline, welcome text, About Us text, Why Choose Us, thank-you message, footer text, Google description, top announcement bar | **Page Content** |
| Customer reviews | **Testimonials** (add only genuine reviews) |
| Special offers on the home page | **Offers** |

Click **Save changes** - the live website updates at once. Notes:
- Type phone numbers any way you like (`80502 62009`, `+91 80502 62009`). The site builds correct call and WhatsApp links.
- Instagram: type just the username (e.g. `makeoverbyroshini`). Leave blank to hide the Instagram icon.
- Google Maps "embed" link is optional and shows a map on the Contact page.
- To change **colours** (needs a tiny code edit): open `public/css/site.css` and edit the colour list at the top (`--rose`, `--gold`, `--blush` ...).

---

## 16. Manage customer enquiries

Admin > **Enquiries**
- See all enquiries with customer name, mobile, email, event name/type, date, time and location.
- **Search** and **filter** by status or event date.
- Change **Status** right in the list: **Pending -> Contacted -> Confirmed / Cancelled**.
- Click **Open** for full details, one-tap **Call / WhatsApp / Email** buttons, and a **private note** only admins see.
- **Delete** unwanted enquiries.
- **Export to Excel / CSV:** click the export button (it follows your current filters). Open the file in Excel.
- Duplicate protection: the same phone + date + event type within 24 hours is saved only once.
- Spam protection: hidden trap field, one-time form token, and a limit of 6 enquiries per hour per visitor.

**Admin users and roles** (Admin > **Admin Users**, Owners only): add/edit/delete users, reset passwords, and tick exactly what each person can manage (Content, Gallery, Services, Enquiries, Users). Roles: Owner (everything), Admin, Editor, Staff (enquiries only). You cannot delete yourself or the last Owner.

---

## 17. Put the website online (deploy)

> ⚠ This site stores its database and photos **on disk**, so it needs hosting with a **permanent disk**. Free "serverless" hosts (Vercel, Netlify, Cloudflare Pages) will **not** work - they erase files. Use a small server (VPS) or a Node host with a persistent disk.

### Before any hosting
1. Buy a domain (e.g. `makeoverbyroshini.com`) from any registrar.
2. In `.env` on the server set: `NODE_ENV=production`, `SITE_URL=https://your-domain`, `TRUST_PROXY=1`, your SMTP lines, and (optional) the AI key.

### Option A - VPS (Ubuntu 22.04/24.04) - recommended, about ₹400-800/month
Providers: DigitalOcean, Hostinger VPS, AWS Lightsail, Contabo...

1. Create the server, note its IP, and point your domain's **A record** to that IP.
2. Connect: `ssh root@YOUR_SERVER_IP`
3. Install Node.js 22, Nginx, Git tools:
```bash
apt update && apt install -y nginx unzip curl
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs
npm install -g pm2
```
4. Upload the project (without `node_modules`) to `/var/www/makeover` (use WinSCP / FileZilla / `scp`), then:
```bash
cd /var/www/makeover
npm install --omit=dev
cp .env.example .env && nano .env      # fill the values as described above
npm run create-admin
pm2 start server.js --name makeover
pm2 save && pm2 startup                 # run the command it prints, so it restarts after reboot
```
5. Nginx: `nano /etc/nginx/sites-available/makeover` and paste (change the domain):
```nginx
server {
    server_name your-domain.com www.your-domain.com;
    client_max_body_size 25M;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
```bash
ln -s /etc/nginx/sites-available/makeover /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
apt install -y certbot python3-certbot-nginx
certbot --nginx -d your-domain.com -d www.your-domain.com     # free HTTPS
```
6. Open `https://your-domain.com`. Done! Set up a weekly backup: `crontab -e` and add
`0 3 * * 0 cd /var/www/makeover && npm run backup` then copy the `backups` folder off the server regularly.

**To update later:** upload changed files, run `npm install --omit=dev` if `package.json` changed, then `pm2 restart makeover`.

### Option B - Render / Railway / Fly.io (Node host with a disk)
1. Put the project in a private GitHub repository (`.env`, `data`, `uploads` are already ignored).
2. Create a **Web Service** from the repo. Build command: `npm install`. Start command: `npm start`.
3. Add a **persistent disk/volume** (paid feature on these hosts) mounted e.g. at `/var/data`, and set environment variables `DATA_DIR=/var/data/db` and `UPLOAD_DIR=/var/data/uploads`, plus all `.env` values (`NODE_ENV=production`, `TRUST_PROXY=1`, `SITE_URL`, SMTP...).
4. Run `npm run create-admin` in the host's **Shell** tab.
5. Connect your domain in the host's settings (they give free HTTPS).
(Without a persistent disk you will **lose enquiries and photos** on every restart.)

---

## 18. Troubleshooting

| Problem | Fix |
|---|---|
| `'node' is not recognized` | Install Node.js (section 4), then close and reopen the terminal |
| `npm install` errors about `better-sqlite3` or `sharp` | Install Node **LTS 20/22** (very new/old versions may lack ready-made files). Delete the `node_modules` folder and run `npm install` again |
| `Error: listen EADDRINUSE :::3000` | The site is already running somewhere, or another program uses port 3000. Close the other terminal, or set `PORT=3001` in `.env` |
| Page does not open | Is the terminal still showing "Website running"? Use exactly `http://localhost:3000` |
| "No admin account yet" on login page | Run `npm run create-admin` |
| "Incorrect email or password" | Check caps lock. After 5 wrong tries the account locks for 15 minutes (another Owner can press **Unlock** in Admin Users) |
| "Too many login attempts / enquiries" | Wait 15 minutes / 1 hour. (Behind a proxy make sure `TRUST_PROXY=1`, otherwise all visitors share one limit) |
| "Your session expired or the form was invalid" | Refresh the page and submit again. Make sure browser cookies are on |
| Enquiry saved but no emails | Dashboard shows "Email: Not configured" > fill `SMTP_*` in `.env`, restart, run `npm run test-email`. Gmail error `535` = you used your normal password; use an **App password** |
| Customer email lands in Spam | Use a proper mail service with your own domain in `MAIL_FROM` (Option B in step 8) |
| Instagram / map / review button missing | They are hidden while blank - add them in **Business & Contact** |
| Photo will not upload | Must be JPG, PNG or WEBP under 8 MB. Behind Nginx add `client_max_body_size 25M;` |
| Fonts look plain | The site loads Google Fonts; they need internet access in the visitor's browser |
| Chatbot says only simple things | That is the built-in helper. Add an AI key (step 9) and more FAQs / service details |
| Photos vanished after redeploy | Your host has no persistent disk (section 17). Restore from backup and use a disk/volume |
| Something else | Look at the terminal where the site runs - errors print there. Run `npm test` to check the whole system |

### Run the automatic tests
```bash
npm test
```
This starts a temporary copy of the site, with a fake email server, and checks: pages, enquiry form, emails, duplicate blocking, admin login/lockout, photos, services, users/permissions, CSV export, chatbot and rate limiting. Expect `# pass 14` and `# fail 0`.

---

## Security summary

Password hashing (bcrypt) - login lockout and rate limits - CSRF tokens on every form - secure HTTP headers + Content-Security-Policy - uploads verified by actually decoding the image (fake files rejected) and re-saved with random names - server-side validation of every field - role-based permissions - links in settings must start with http(s) - CSV export protected from spreadsheet-formula tricks - secrets only in `.env` on the server.

**Your responsibilities:** use a strong unique admin password, keep `.env` private, use HTTPS online, keep Node.js and the libraries updated (`npm update`, then `npm test`), and take regular backups.
