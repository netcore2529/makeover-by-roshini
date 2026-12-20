// Chatbot endpoint used by the floating chat window:  POST /api/chat
const express = require('express');
const { chatLimiter, chatDailyLimiter } = require('../middleware/security');
const chatbot = require('../lib/chatbot');
const { str } = require('../lib/util');

const router = express.Router();

router.post('/chat', chatLimiter, chatDailyLimiter, async (req, res, next) => {
  try {
    const site = res.locals.site;
    if (site.chatbot_enabled !== '1') return res.status(404).json({ error: 'Chat is not available.' });
    const message = str(req.body.message, 500);
    if (!message) return res.status(400).json({ error: 'Please type a message.' });
    const history = Array.isArray(req.body.history)
      ? req.body.history.slice(-8).map((h) => ({ role: h && h.role === 'assistant' ? 'assistant' : 'user', content: str(h && h.content, 600) }))
      : [];
    res.json(await chatbot.reply(site, history, message));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
