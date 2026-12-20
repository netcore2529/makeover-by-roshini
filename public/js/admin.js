// admin.js - tiny helpers for the admin dashboard.
(function () {
  // mobile menu
  var burger = document.getElementById('burger');
  var side = document.getElementById('side');
  if (burger && side) burger.addEventListener('click', function () { side.classList.toggle('open'); });

  // "Are you sure?" popups for delete buttons (forms with data-confirm="...")
  document.addEventListener('submit', function (e) {
    var msg = e.target.getAttribute && e.target.getAttribute('data-confirm');
    if (msg && !window.confirm(msg)) e.preventDefault();
  });

  // status drop-downs in the enquiries list save as soon as you change them
  document.querySelectorAll('select[data-autosubmit]').forEach(function (s) {
    s.addEventListener('change', function () { s.form.submit(); });
  });

  // choosing a role ticks the matching permission boxes (you can still change them)
  var roleForm = document.querySelector('[data-role-form]');
  if (roleForm) {
    var presets = JSON.parse(roleForm.getAttribute('data-presets') || '{}');
    var role = roleForm.querySelector('select[name=role]');
    if (role) role.addEventListener('change', function () {
      var allowed = presets[role.value] || [];
      roleForm.querySelectorAll('input[name=permissions]').forEach(function (cb) { cb.checked = allowed.indexOf(cb.value) !== -1; });
    });
  }
})();
