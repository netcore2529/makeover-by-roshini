// ---------------------------------------------------------------------------
// settingsSchema.js  -  the list of EVERYTHING the admin can edit on the
// "Website Info", "Branding", "Page Content" and "Chatbot" pages.
//
// Each entry becomes (1) a default value in the database the first time the
// site starts, and (2) an input box on the matching admin page. To add a new
// editable text to the website, add a line here and use it in a view with
// <%= site.your_key %>  - no other change is needed.
// ---------------------------------------------------------------------------

const t = (key, label, def = '', extra = {}) => ({ key, label, type: 'text', def, ...extra });
const ta = (key, label, def = '', extra = {}) => ({ key, label, type: 'textarea', def, ...extra });

const SECTIONS = {
  business: {
    title: 'Business & Contact Info',
    intro: 'These details appear on the Contact page, footer, enquiry emails and the chatbot.',
    groups: [
      {
        heading: 'Business',
        fields: [
          t('site_name', 'Business / Company name', 'Makeover by Roshini', { required: true, max: 80 }),
          t('tagline', 'Tagline', 'Hair • Makeup • Beauty', { max: 120 }),
          ta('address', 'Business location (address)', '', { max: 400, help: 'Shown on the Contact page and footer. Leave blank to hide.' }),
          t('business_hours', 'Working hours', '', { max: 200, help: 'Example: Mon - Sun, by appointment only. Leave blank to hide.' }),
        ],
      },
      {
        heading: 'Phone, WhatsApp & Email',
        fields: [
          { key: 'phone', label: 'Contact phone number', type: 'tel', def: '+918050262009', help: 'Customers tap this to call you.' },
          { key: 'whatsapp', label: 'WhatsApp number', type: 'tel', def: '+918050262009', help: 'Customers tap this to open a WhatsApp chat.' },
          { key: 'default_country_code', label: 'Default country code', type: 'text', def: '91', max: 4, help: 'Used when a number is typed without a country code (91 = India).' },
          { key: 'email', label: 'Public email address', type: 'email', def: 'info.makeoverbyroshini@gmail.com' },
          { key: 'notify_email', label: 'Send new-enquiry emails to', type: 'email', def: '', help: 'Leave blank to use the public email address above.' },
        ],
      },
      {
        heading: 'Social media & links',
        fields: [
          t('instagram_username', 'Instagram username', '', { max: 40, help: 'Without the @ sign, e.g. makeoverbyroshini. Leave blank to hide Instagram on the website.' }),
          { key: 'instagram_url', label: 'Instagram profile URL', type: 'url', def: '', help: 'Optional. If blank, it is built from the username.' },
          { key: 'facebook_url', label: 'Facebook page URL', type: 'url', def: '' },
          { key: 'youtube_url', label: 'YouTube channel URL', type: 'url', def: '' },
          { key: 'pinterest_url', label: 'Pinterest URL', type: 'url', def: '' },
          { key: 'google_maps_url', label: 'Google Maps location link', type: 'url', def: '', help: 'Open your place in Google Maps > Share > Copy link.' },
          { key: 'google_maps_embed_url', label: 'Google Maps embed link (optional)', type: 'url', def: '', help: 'Google Maps > Share > Embed a map > copy ONLY the address inside src="...". Shows a map on the Contact page.' },
          { key: 'google_review_url', label: 'Google review link', type: 'url', def: '', help: 'Your "Write a review" link from Google Business Profile.' },
        ],
      },
    ],
  },

  branding: {
    title: 'Logo & Photos',
    intro: 'Upload a new image to replace the current one. JPG, PNG or WEBP, up to 8 MB.',
    groups: [
      {
        heading: 'Images',
        fields: [
          { key: 'logo', label: 'Website logo', type: 'image', def: '/img/logo.png', help: 'Shown in the menu bar, footer and browser tab.' },
          { key: 'hero_image', label: 'Homepage banner photo', type: 'image', def: '/img/banner.webp', help: 'The large image at the top of the home page.' },
          { key: 'about_image', label: 'About Us photo', type: 'image', def: '', help: 'Photo of the makeup artist or studio for the About Us page.' },
        ],
      },
    ],
  },

  content: {
    title: 'Page Content',
    intro: 'All the words on the public pages. Blank lines start a new paragraph.',
    groups: [
      {
        heading: 'Announcement bar (top of every page)',
        fields: [t('announcement_text', 'Announcement text', '', { max: 200, help: 'Special offer or notice. Leave blank to hide the bar.' })],
      },
      {
        heading: 'Home page',
        fields: [
          t('hero_headline', 'Main headline', 'Beauty That Celebrates You', { max: 100 }),
          ta('hero_text', 'Welcome message', 'Professional bridal, party and occasion makeup, hairstyling and more - crafted to make your special day unforgettable.', { max: 400 }),
          t('home_intro_title', 'Introduction title', 'Welcome to Makeover by Roshini', { max: 100 }),
          ta('home_intro_text', 'Short introduction', 'Every celebration deserves a look that feels like you. From a graceful bride to a joyful guest, we bring care, skill and a gentle touch to every makeover.\n\nTell us about your event and we will help you plan the perfect look.', { max: 1200 }),
        ],
      },
      {
        heading: 'Enquiry / Booking page',
        fields: [
          ta('enquiry_intro', 'Text above the booking form', 'Tell us about your special occasion and we will get back to you shortly to plan your look.', { max: 400 }),
          t('thank_you_title', 'Thank-you title', 'Thank You for Choosing Us!', { max: 100 }),
          ta('thank_you_text', 'Thank-you message', 'Your enquiry has been successfully submitted. We are delighted to be a part of your special moments.\n\nEvery beautiful look begins with a little conversation. Our team will contact you soon.', { max: 600 }),
          t('thank_you_tagline', 'Thank-you closing line', 'Stay Beautiful, Stay Special!', { max: 100 }),
        ],
      },
      {
        heading: 'About Us page',
        fields: [
          t('about_title', 'Page heading', 'About Makeover by Roshini', { max: 100 }),
          ta('about_intro', 'Makeup artist introduction', 'Hello, I am Roshini - a makeup artist who believes that the right look can make you feel like the best version of yourself.', { max: 800 }),
          ta('about_story', 'Business story', 'Makeover by Roshini was created with one simple idea: every person deserves to feel confident and beautiful on the days that matter most.\n\nWhat started as a passion for makeup and hair has grown into a studio people trust for weddings, receptions, parties and everyday celebrations.', { max: 2000 }),
          ta('about_experience', 'Professional experience', 'Add your years of experience, training, certifications and the kinds of events you have worked on. (Edit this in Admin > Page Content.)', { max: 1200 }),
          ta('about_expertise', 'Makeup expertise', 'Bridal and reception makeup, party and guest looks, hairstyling, saree draping and box folding, and nail art - all tailored to your skin tone, outfit and personal style.', { max: 1200 }),
          ta('about_vision', 'Vision', 'To be the most trusted name for makeovers that bring out natural confidence and beauty.', { max: 600 }),
          ta('about_mission', 'Mission', 'To deliver a calm, professional and personal experience - using quality products, hygienic tools and genuine care for every client.', { max: 600 }),
          ta('about_why', 'Why choose us? (one point per line)', 'Looks customised for your skin tone and outfit\nHygienic tools and quality products\nCalm, friendly and punctual service\nBridal, party and guest looks under one roof', { max: 1200 }),
        ],
      },
      {
        heading: 'Footer & search engines',
        fields: [
          ta('footer_description', 'Short business description (footer)', 'Hair, makeup and beauty services for weddings, parties and every special occasion.', { max: 300 }),
          t('copyright_text', 'Copyright text', '', { max: 150, help: 'Leave blank for the automatic "(c) year Business name. All rights reserved."' }),
          ta('seo_description', 'Google search description', 'Professional bridal, party and occasion makeup, hairstyling, saree draping and nail art. Book your appointment today.', { max: 300, help: 'The short text Google shows under your website name.' }),
        ],
      },
    ],
  },

  chatbot: {
    title: 'AI Chatbot',
    intro: 'The chatbot only answers from the verified information on this website and on this page. It never invents prices or confirms bookings.',
    groups: [
      {
        heading: 'Chatbot settings',
        fields: [
          { key: 'chatbot_enabled', label: 'Show the chatbot on the website', type: 'checkbox', def: '1' },
          t('chatbot_name', 'Chatbot name', 'Beauty Assistant', { max: 60 }),
          ta('chatbot_greeting', 'First message customers see', 'Hi! I am the virtual assistant for Makeover by Roshini. Ask me about our services, location, or how to book an appointment.', { max: 400 }),
          ta('chatbot_extra_info', 'Extra verified information for the chatbot', '', {
            max: 2000,
            help: 'Optional. Add anything the chatbot may tell customers, for example advance booking policy, travel to venues, or price ranges. Prices set on each Service are also used. If a detail is not written here or in Services, the chatbot will say it does not know.',
          }),
        ],
      },
    ],
  },
};

// Flat helpers ---------------------------------------------------------------
const ALL_FIELDS = [];
for (const [section, s] of Object.entries(SECTIONS)) {
  for (const g of s.groups) for (const f of g.fields) ALL_FIELDS.push({ ...f, section });
}
const DEFAULTS = Object.fromEntries(ALL_FIELDS.map((f) => [f.key, f.def]));

module.exports = { SECTIONS, ALL_FIELDS, DEFAULTS };
