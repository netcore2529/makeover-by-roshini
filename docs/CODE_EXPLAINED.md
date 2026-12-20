# Code explained (for beginners)

This file tells you **what each important file does** and **how the main actions flow** through the code. Open the file named in each section to follow along; the code has short comments in the places that matter.

## How a web request works here (the big picture)

1. A visitor opens `https://your-site/services`.
2. `server.js` receives it, runs the "middleware" (security headers, cookies/session, loads your editable settings), and hands it to the matching **route** (`src/routes/public.js`).
3. The route reads data from the database (`src/db.js`), then **renders a template** from `views/` (e.g. `views/services.ejs`) into HTML.
4. The browser shows the HTML and loads `public/css/site.css` and small scripts from `public/js/`.

Admin pages work the same way, but `src/routes/admin/*` first checks that you are logged in and allowed.

## Root files

| File | Purpose |
|---|---|
| `server.js` | Builds the Express app: security headers, static files (`/uploads`, `/css` ...), sessions, shared template values (`site`, `icon`...), mounts all routes, 404 + error pages. |
| `package.json` | Libraries used + shortcuts (`npm start`, `npm test`, `npm run create-admin` ...). |
| `.env.example` | Template for the secret `.env` file. |

## `src/` (the brain)

| File | What it does |
|---|---|
| `config.js` | Reads `.env` once. Creates the data/uploads folders. Makes a random session secret if you did not set one. |
| `db.js` | Opens `data/app.db`, runs `CREATE TABLE IF NOT EXISTS` for every table (users, sessions, settings, services, categories, photos, testimonials, offers, faqs, enquiries) and inserts starting data **only if missing**. |
| `settingsSchema.js` | **One list of every editable setting** (key, label, type, default, help text). It drives (1) the default values in the database and (2) the admin forms. To add a new editable text: add a line here, then show it in a view as `<%= site.your_key %>`. |
| `permissions.js` | Defines permissions (`content`, `gallery`, `services`, `enquiries`, `users`), the role presets, and `userCan(user, permission)`. |

### `src/middleware/`
| File | What it does |
|---|---|
| `security.js` | `securityHeaders` (helmet + Content-Security-Policy), `csrf` (secret token per visitor session, checked on every POST), and the rate limiters (login, enquiry, chat, admin). |
| `auth.js` | `loadUser` (finds the logged-in admin on each request; a deleted/disabled admin is instantly logged out), `requireLogin`, `requirePermission('services')`. |

### `src/lib/` (helpers)
| File | Key functions |
|---|---|
| `settings.js` | `getAll()` reads all settings and adds ready links: `phoneHref` (`tel:`), `whatsappHref` (`wa.me`), `instagramHref`, `mapsHref`, `reviewHref`... A link is empty if the admin left it blank - views hide empty ones. |
| `util.js` | `phoneDigits`, `phoneDisplay` (turn any typed number into `+91 80502 62009`), `slugify`, `paragraphs`, `isHttpUrl`, date/time formatting, `escapeHtml`. |
| `validators.js` | `validateEnquiry()` - checks name, Indian/international mobile, email, event date (not past) and time, event type, "Others" text, location. Returns `{errors, values}`. |
| `mailer.js` | `sendOwnerNotification`, `sendCustomerAcknowledgement`, `sendTestEmail`, `verify`. Never crashes the site: returns `sent`, `failed` or `not_configured`. All customer text is HTML-escaped. |
| `images.js` | `upload` (multer, memory only), `processImage()` (really decodes the image with sharp, allows only JPEG/PNG/WEBP, fixes rotation, strips metadata, resizes, saves `.webp` + thumbnail with random names), `removeUpload()`. |
| `chatbot.js` | `reply()` - builds the verified facts from the database, asks Claude (if a key exists) with strict rules, otherwise uses `ruleBased()`. Also returns button links (Book, WhatsApp, Maps). |
| `sessionStore.js` | Stores login sessions in the database. |
| `order.js` | `moveRow()` - the up/down arrows; `nextOrder`/`topOrder` for new items. |
| `csv.js` | Builds Excel-friendly CSV (UTF-8 BOM, formula-injection guard). |
| `icons.js` | Inline SVG icons: `<%- icon('phone') %>`. |

### `src/routes/` (what each web address does)
| File | Addresses |
|---|---|
| `public.js` | `/`, `/about`, `/services`, `/gallery`, `/contact`, `/robots.txt`, `/sitemap.xml` |
| `enquiry.js` | `/enquiry` (form), `POST /enquiry` (save), `/enquiry/thank-you` |
| `chat.js` | `POST /api/chat` (chatbot) |
| `admin/index.js` | `/admin/login`, logout, dashboard, `/admin/account`, test email |
| `admin/site.js` | `/admin/settings/:section` (business, branding, content, chatbot), testimonials, offers, FAQs |
| `admin/gallery.js` | `/admin/photos`, `/admin/categories` |
| `admin/services.js` | `/admin/services` |
| `admin/enquiries.js` | `/admin/enquiries`, details, status, delete, `export.csv` |
| `admin/users.js` | `/admin/users` |

## Flow 1 - Customer submits the appointment form (`src/routes/enquiry.js`)
1. `GET /enquiry` makes a one-time **form token** and a CSRF token, and builds the dropdown from active services + "Others". `?service=bridal-makeup` pre-selects a service.
2. `POST /enquiry` checks in order: rate limit -> CSRF -> hidden trap field -> one-time token -> `validateEnquiry` -> duplicate hash (phone+date+type in 24h).
3. The enquiry is inserted (reference like `MBR-261220-A3F9`).
4. In the background (`setImmediate`) two emails are sent and their result stored (`owner_email_status`, `customer_email_status`).
5. Redirect to the thank-you page (text editable in Page Content).

## Flow 2 - Admin login (`src/routes/admin/index.js`)
Find user by email -> compare password with bcrypt (always runs a comparison so timing does not reveal if the email exists) -> after 5 failures lock 15 minutes -> on success create a **new session id** (`regenerate`) and redirect.

## Flow 3 - Uploading photos (`src/routes/admin/gallery.js`)
multer holds files in memory -> `processImage` verifies each one -> only valid ones are saved/inserted -> a summary message lists any that failed. Deleting removes the database row **and** both files.

## Flow 4 - A change in the dashboard appears on the website
Every public request calls `settings.getAll()` and queries services/photos live, so there is no cache: **Save = live**.

## Flow 5 - Chatbot (`src/lib/chatbot.js`)
Browser (`public/js/chat.js`) -> `POST /api/chat` -> verified facts from DB -> Claude **or** rule-based answer -> reply + action buttons. The reply is shown with `textContent` (never as HTML), so it cannot inject code.

## Views (`views/`)
- `partials/header.ejs` / `footer.ejs`: head tags (SEO, Open Graph, JSON-LD), menu, footer, chatbot widget. Every page starts with `include('partials/header')` and ends with `include('partials/footer')`.
- `<%= value %>` prints text **safely escaped**. `<%- value %>` prints raw HTML and is used only for our own icons.
- `views/admin/*`: dashboard pages. `settings.ejs` builds any settings form from `settingsSchema.js`; `simple-list.ejs` serves testimonials, offers and FAQs.

## Tests (`tests/`)
`tests/app.test.js` starts the real site with a temporary database and a fake SMTP server (`tests/helpers.js`) and acts like a visitor and an admin. Run with `npm test`.
