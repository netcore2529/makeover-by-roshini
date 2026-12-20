// site.js - small behaviours used on every public page.
(function () {
  // Mobile menu
  var toggle = document.getElementById('nav-toggle');
  var menu = document.getElementById('nav-menu');
  if (toggle && menu) {
    toggle.addEventListener('click', function () {
      var open = menu.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    menu.addEventListener('click', function (e) { if (e.target.tagName === 'A') menu.classList.remove('open'); });
  }

  // Fade-in animation when sections scroll into view
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  // Enquiry form: show the extra box when "Others" is chosen, basic checks, no double-submit
  var form = document.querySelector('[data-enquiry-form]');
  if (form) {
    var select = form.querySelector('[data-type-select]');
    var wrap = document.getElementById('other-wrap');
    var other = document.getElementById('event_type_other');
    function syncOther() {
      var show = select.value === 'Others';
      wrap.hidden = !show;
      other.required = show;
      if (!show) other.value = '';
    }
    select.addEventListener('change', syncOther);
    syncOther();

    form.addEventListener('submit', function (e) {
      var firstBad = null;
      form.querySelectorAll('.field').forEach(function (f) {
        var input = f.querySelector('input, select, textarea');
        if (!input || f.hidden) return;
        var small = f.querySelector('.err');
        var ok = input.checkValidity();
        if (ok && input.name === 'phone') {
          var p = input.value.replace(/[\s()-]/g, '');
          ok = /^(\+?91|0)?[6-9]\d{9}$/.test(p) || /^\+\d{8,15}$/.test(p);
        }
        f.classList.toggle('has-error', !ok);
        if (small) {
          small.textContent = ok ? '' : (input.name === 'phone' ? 'Please enter a valid mobile number (for example 9876543210).' : (input.validationMessage || 'Please check this field.'));
        }
        if (!ok && !firstBad) firstBad = input;
      });
      if (firstBad) { e.preventDefault(); firstBad.focus(); return; }
      var btn = form.querySelector('[data-submit]');
      btn.disabled = true;
      btn.textContent = 'Sending...';
    });
  }
})();
