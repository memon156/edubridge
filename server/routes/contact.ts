import crypto from 'crypto';
import { Router } from 'express';
import { rateLimitContact } from '../middleware/rateLimit';
import { mutateStore } from '../services/store';
import { isValidEmail, validateBoundedString } from '../utils/validation';

export const contactRouter = Router();

contactRouter.post('/api/contact', rateLimitContact, async (req, res, next) => {
  try {
    const { name, email, message } = req.body || {};
    const cleanName = validateBoundedString(name, { min: 1, max: 80 });
    const cleanMessage = validateBoundedString(message, { min: 5, max: 1200 });
    if (!cleanName || !isValidEmail(email) || !cleanMessage) {
      res.status(400).json({ error: 'Please provide your name, a valid email, and a message (5–1200 chars).' });
      return;
    }
    await mutateStore((store) => {
      store.contactMessages.unshift({
        id: crypto.randomUUID(),
        name: cleanName,
        email: email.trim().slice(0, 120),
        message: cleanMessage,
        createdAt: new Date().toISOString(),
      });
    });
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});
