// chat.js - the floating chatbot window. Messages go to POST /api/chat.
(function () {
  var root = document.getElementById('chat');
  if (!root) return;
  var toggle = document.getElementById('chat-toggle');
  var panel = document.getElementById('chat-panel');
  var closeBtn = document.getElementById('chat-close');
  var log = document.getElementById('chat-log');
  var form = document.getElementById('chat-form');
  var input = document.getElementById('chat-input');
  var quick = document.getElementById('chat-quick');
  var history = [];
  var greeted = false;
  var busy = false;

  function add(text, cls) {
    var d = document.createElement('div');
    d.className = 'msg ' + cls;
    d.textContent = text; // textContent = safe, never interpreted as HTML
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    return d;
  }
  function addActions(actions) {
    if (!actions || !actions.length) return;
    var box = document.createElement('div');
    box.className = 'msg-actions';
    actions.forEach(function (a) {
      if (!/^(\/|https?:\/\/)/.test(a.url)) return;
      var link = document.createElement('a');
      link.href = a.url;
      link.textContent = a.label;
      if (/^https?:/.test(a.url)) { link.target = '_blank'; link.rel = 'noopener'; }
      box.appendChild(link);
    });
    log.appendChild(box);
    log.scrollTop = log.scrollHeight;
  }

  function openChat() {
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    if (!greeted) { add(root.dataset.greeting, 'bot'); greeted = true; }
    input.focus();
  }
  function closeChat() { panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); toggle.focus(); }
  toggle.addEventListener('click', function () { panel.hidden ? openChat() : closeChat(); });
  closeBtn.addEventListener('click', closeChat);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) closeChat(); });

  async function ask(text) {
    if (busy || !text) return;
    busy = true;
    add(text, 'user');
    var typing = add('Typing...', 'bot typing');
    try {
      var res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: history.slice(-8) }),
      });
      var data = await res.json();
      typing.remove();
      if (!res.ok) { add(data.error || 'Sorry, something went wrong. Please try again.', 'bot'); }
      else {
        add(data.reply, 'bot');
        addActions(data.actions);
        history.push({ role: 'user', content: text }, { role: 'assistant', content: data.reply });
      }
    } catch (err) {
      typing.remove();
      add('Sorry, I could not connect. Please try again or contact us on WhatsApp.', 'bot');
    }
    busy = false;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var text = input.value.trim();
    input.value = '';
    ask(text);
  });
  quick.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-q]');
    if (b) ask(b.dataset.q);
  });
})();
