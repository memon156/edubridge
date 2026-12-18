import { Router } from 'express';
import { isPublicStatus, readStore } from '../services/store';

export const contentRouter = Router();

contentRouter.get('/api/content', (_req, res) => {
  const store = readStore();
  res.json({
    adminMcqs: store.adminMcqs.filter((m) => isPublicStatus(m.contentStatus)),
    dailyChallengeOverrides: store.dailyChallengeOverrides,
    gamificationConfig: store.gamificationConfig,
    chapterResources: store.chapterResources,
    diagramNotes: store.diagramNotes,
    customSubjects: store.subjects.filter((s) => isPublicStatus(s.contentStatus)),
    customChapters: store.chapters.filter((c) => isPublicStatus(c.contentStatus)),
    textbooks: store.textbooks.filter((tb) => isPublicStatus(tb.contentStatus)),
    uploadedNotes: store.uploadedNotes.filter((n) => isPublicStatus(n.contentStatus)),
    adminNotes: store.adminNotes.filter((n) => isPublicStatus(n.contentStatus)),
    shortLongQuestions: store.shortLongQuestions.filter((q) => isPublicStatus(q.contentStatus)),
    adminDiagrams: store.adminDiagrams.filter((d) => isPublicStatus(d.contentStatus)),
  });
});
