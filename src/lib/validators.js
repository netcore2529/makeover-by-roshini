// ---------------------------------------------------------------------------
// validators.js  -  server-side checks for the enquiry form. (The browser also
// checks, but browsers can be bypassed, so the server always re-checks.)
// ---------------------------------------------------------------------------
const { str, phoneDigits } = require('./util');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function todayIso() {
  // "today" in India time, so a customer in India is never told "date is in the past" wrongly
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

/**
 * Checks the appointment form.
 * @param body            req.body
 * @param allowedTypes    list of valid event types (the active services + "Others")
 * @returns { errors, values } - errors is an object {field: message}
 */
function validateEnquiry(body, allowedTypes, countryCode = '91') {
  const v = {
    name: str(body.name, 100),
    phone: str(body.phone, 25),
    email: str(body.email, 150).toLowerCase(),
    event_name: str(body.event_name, 120),
    event_date: str(body.event_date, 10),
    event_time: str(body.event_time, 5),
    event_type: str(body.event_type, 80),
    event_type_other: str(body.event_type_other, 120),
    location: str(body.location, 250),
    message: str(body.message, 1000),
  };
  const errors = {};

  if (v.name.length < 2) errors.name = 'Please enter your full name.';
  else if (!/^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u.test(v.name)) errors.name = 'Name can contain only letters and spaces.';

  // Mobile: a 10-digit Indian mobile (starts 6-9) with optional +91/0, or an international number
  const digits = phoneDigits(v.phone, countryCode);
  const raw = v.phone.replace(/[\s()-]/g, '');
  const indian = /^(?:\+?91|0)?[6-9]\d{9}$/.test(raw);
  const international = /^\+\d{8,15}$/.test(raw);
  if (!/^[\d+\s()-]+$/.test(v.phone) || !(indian || international)) errors.phone = 'Please enter a valid mobile number (for example 9876543210).';
  else v.phone_digits = digits;

  if (!EMAIL_RE.test(v.email) || v.email.length > 150) errors.email = 'Please enter a valid email address.';

  if (v.event_name.length < 2) errors.event_name = 'Please enter the name of your event.';

  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.event_date) || Number.isNaN(new Date(`${v.event_date}T00:00:00`).getTime())) {
    errors.event_date = 'Please choose the event date.';
  } else if (v.event_date < todayIso()) {
    errors.event_date = 'The event date cannot be in the past.';
  } else if (v.event_date > `${Number(todayIso().slice(0, 4)) + 3}${todayIso().slice(4)}`) {
    errors.event_date = 'Please choose a date within the next 3 years.';
  }

  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v.event_time)) errors.event_time = 'Please choose the event time.';

  if (!allowedTypes.includes(v.event_type)) errors.event_type = 'Please select an event type.';
  if (v.event_type === 'Others' && v.event_type_other.length < 2) errors.event_type_other = 'Please tell us which event or service you need.';
  if (v.event_type !== 'Others') v.event_type_other = '';

  if (v.location.length < 3) errors.location = 'Please enter your location (area / city / venue).';

  return { errors, values: v };
}

module.exports = { validateEnquiry, EMAIL_RE, todayIso };
