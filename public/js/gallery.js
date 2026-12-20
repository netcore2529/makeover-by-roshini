// gallery.js - category filter + full-screen photo viewer (lightbox).
(function () {
  var grid = document.getElementById('photo-grid');
  var chips = document.querySelectorAll('.chip[data-filter]');
  var emptyMsg = document.getElementById('gallery-empty');

  function applyFilter(slug) {
    var shown = 0;
    document.querySelectorAll('#photo-grid .photo').forEach(function (p) {
      var match = slug === 'all' || p.dataset.cat === slug;
      p.hidden = !match;
      if (match) shown += 1;
    });
    chips.forEach(function (c) { c.classList.toggle('on', c.dataset.filter === slug); });
    if (emptyMsg) emptyMsg.hidden = shown !== 0;
  }
  if (grid) {
    chips.forEach(function (c) { c.addEventListener('click', function () { applyFilter(c.dataset.filter); }); });
    var wanted = new URLSearchParams(location.search).get('category');
    if (wanted) applyFilter(wanted);
  }
})();

// Lightbox works on any page that has links with class "js-lightbox"
(function () {
  var links = Array.prototype.slice.call(document.querySelectorAll('a.js-lightbox'));
  if (!links.length) return;
  var box = document.createElement('div');
  box.className = 'lightbox';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Photo viewer');
  box.innerHTML = '<button class="lb-btn lb-close" aria-label="Close" type="button">&#10005;</button>' +
    '<button class="lb-btn lb-prev" aria-label="Previous photo" type="button">&#8249;</button>' +
    '<img alt=""><div class="lightbox-cap"><strong></strong><span></span></div>' +
    '<button class="lb-btn lb-next" aria-label="Next photo" type="button">&#8250;</button>';
  document.body.appendChild(box);
  var img = box.querySelector('img');
  var title = box.querySelector('strong');
  var desc = box.querySelector('span');
  var current = 0;
  var visible = [];

  function visibleLinks() { return links.filter(function (l) { return !l.hidden; }); }
  function show(i) {
    current = (i + visible.length) % visible.length;
    var l = visible[current];
    img.src = l.getAttribute('href');
    img.alt = l.dataset.title || '';
    title.textContent = l.dataset.title || '';
    desc.textContent = l.dataset.desc || '';
  }
  function open(l) { visible = visibleLinks(); show(visible.indexOf(l)); box.hidden = false; document.body.style.overflow = 'hidden'; box.querySelector('.lb-close').focus(); }
  function close() { box.hidden = true; img.src = ''; document.body.style.overflow = ''; }

  links.forEach(function (l) { l.addEventListener('click', function (e) { e.preventDefault(); open(l); }); });
  box.querySelector('.lb-close').addEventListener('click', close);
  box.querySelector('.lb-prev').addEventListener('click', function () { show(current - 1); });
  box.querySelector('.lb-next').addEventListener('click', function () { show(current + 1); });
  box.addEventListener('click', function (e) { if (e.target === box) close(); });
  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') show(current - 1);
    if (e.key === 'ArrowRight') show(current + 1);
  });
  // swipe on phones
  var x0 = null;
  box.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
    x0 = null;
  });
})();
