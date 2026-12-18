import crypto from 'crypto';
import { Router } from 'express';
import { type AuthRequest, requireAuth } from '../middleware/auth';
import { mutateStore, readStore, serializeUser, type StoredConversation, syncUserCollections } from '../services/store';
import { isValidSafeId, validateBoundedString } from '../utils/validation';

export const studentRouter = Router();

studentRouter.get('/api/student/state', requireAuth, (req: AuthRequest, res) => {
  const store = readStore();
  const user = store.users.find((u) => u.id === req.authUser?.uid);
  if (!user) {
    res.status(404).json({ error: 'User profile not found.' });
    return;
  }
  res.json({ state: user.state, user: serializeUser(user) });
});

studentRouter.put('/api/student/state', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { state } = req.body || {};
    if (!state || typeof state !== 'object' || Array.isArray(state)) {
      res.status(400).json({ error: 'Valid state payload is required.' });
      return;
    }
    const incomingState = state as Record<string, unknown>;
    const found = await mutateStore((store) => {
      const idx = store.users.findIndex((u) => u.id === req.authUser?.uid);
      if (idx === -1) return false;
      store.users[idx].state = incomingState;
      syncUserCollections(store, store.users[idx], incomingState);
      return true;
    });
    if (!found) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    res.json({ ok: true, syncedAt: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

studentRouter.get('/api/student/conversations', requireAuth, (req: AuthRequest, res) => {
  const store = readStore();
  const list = store.aiConversations
    .filter((c) => c.userId === req.authUser?.uid)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  res.json({ conversations: list });
});

studentRouter.post('/api/student/conversations', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { id, title, subject, classLevel, messages } = req.body || {};
    if (!Array.isArray(messages)) {
      res.status(400).json({ error: 'Messages array is required.' });
      return;
    }
    const userId = req.authUser!.uid;
    const convId = isValidSafeId(id, 3, 100) ? id.trim() : `conv-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const cleanMessages = messages
      .slice(-50)
      .filter((m): m is { role?: unknown; content?: unknown; createdAt?: unknown; source?: unknown } =>
        Boolean(m && typeof m === 'object')
      )
      .map((m) => ({
        role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: String(m.content || '').slice(0, 12000),
        createdAt: typeof m.createdAt === 'string' ? m.createdAt.slice(0, 40) : now,
        ...(typeof m.source === 'string' ? { source: m.source.slice(0, 24) } : {}),
      }));

    const outcome = await mutateStore((store) => {
      const existingIdx = store.aiConversations.findIndex((c) => c.id === convId);
      if (existingIdx !== -1 && store.aiConversations[existingIdx].userId !== userId) {
        return { forbidden: true as const };
      }
      const record: StoredConversation = {
        id: convId,
        userId,
        title: validateBoundedString(title, { min: 1, max: 120 }) || 'Study Session',
        subject: validateBoundedString(subject, { min: 1, max: 40 }) || 'general-knowledge',
        classLevel: classLevel === '10' ? '10' : classLevel === 'general' ? 'general' : '9',
        messages: cleanMessages,
        updatedAt: now,
      };
      if (existingIdx !== -1) {
        store.aiConversations[existingIdx] = record;
      } else {
        store.aiConversations.unshift(record);
      }
      return { forbidden: false as const, record };
    });

    if (outcome.forbidden) {
      res.status(403).json({ error: 'Cannot modify another student conversation.' });
      return;
    }
    res.status(201).json({ conversation: outcome.record });
  } catch (err) {
    next(err);
  }
});

studentRouter.delete('/api/student/conversations/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    if (!isValidSafeId(req.params.id, 2, 100)) {
      res.status(400).json({ error: 'Invalid conversation ID.' });
      return;
    }
    const outcome = await mutateStore((store) => {
      const existing = store.aiConversations.find((c) => c.id === req.params.id);
      if (!existing) return 'not_found' as const;
      if (existing.userId !== req.authUser?.uid) return 'forbidden' as const;
      store.aiConversations = store.aiConversations.filter((c) => c.id !== req.params.id);
      return 'ok' as const;
    });
    if (outcome === 'not_found') {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    if (outcome === 'forbidden') {
      res.status(403).json({ error: 'Cannot delete another student conversation.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
