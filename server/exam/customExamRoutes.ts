import crypto from 'crypto';
import type { Express } from 'express';
import type { BoardName, CustomExamPaper, SubjectId } from '../../src/types/edu';
import { resolveScheduleStatus, type MergedContentLoader } from './helpers';
import { VALID_DIFFICULTIES, VALID_EXAM_MODES, type ExamEngineDeps } from './types';

export function registerCustomExamRoutes(
  app: Express,
  deps: ExamEngineDeps,
  getMergedContent: MergedContentLoader
): void {
  app.get('/api/admin/exams', deps.requireAdmin, (_req, res) => {
    const store = deps.readStore();
    const exams = (store.customExams || []).map((e) => ({
      ...e,
      scheduleStatus: resolveScheduleStatus(e),
    }));
    res.json({ exams });
  });

  app.get('/api/admin/exams/:id/preview', deps.requireAdmin, (req, res) => {
    const { store, mcqs, qa } = getMergedContent(true);
    const exam = (store.customExams || []).find((e) => e.id === req.params.id);
    if (!exam) {
      res.status(404).json({ error: 'Custom examination not found.' });
      return;
    }
    const mcqMap = new Map(mcqs.map((m) => [m.id, m]));
    const qaMap = new Map(qa.map((q) => [q.id, q]));
    res.json({
      exam,
      mcqs: exam.mcqIds.map((id) => mcqMap.get(id)).filter(Boolean),
      shorts: exam.shortIds.map((id) => qaMap.get(id)).filter(Boolean),
      longs: exam.longIds.map((id) => qaMap.get(id)).filter(Boolean),
    });
  });

  app.post('/api/admin/exams', deps.requireAdmin, (req, res) => {
    const b = req.body || {};
    const title = typeof b.title === 'string' ? b.title.trim() : '';
    if (title.length < 4) {
      res.status(400).json({ error: 'Examination title must be at least 4 characters.' });
      return;
    }
    const { store, mcqs, qa } = getMergedContent(true);
    const mcqIds = Array.isArray(b.mcqIds) ? b.mcqIds.map(String).filter(Boolean) : [];
    const shortIds = Array.isArray(b.shortIds) ? b.shortIds.map(String).filter(Boolean) : [];
    const longIds = Array.isArray(b.longIds) ? b.longIds.map(String).filter(Boolean) : [];
    if (mcqIds.length + shortIds.length + longIds.length === 0) {
      res.status(400).json({ error: 'Select at least one MCQ, Short, or Long question for this examination.' });
      return;
    }

    const mcqMap = new Map(mcqs.map((m) => [m.id, m]));
    const qaMap = new Map(qa.map((q) => [q.id, q]));
    const totalMarks =
      mcqIds.reduce((s: number, id: string) => s + (mcqMap.get(id)?.marks || 1), 0) +
      shortIds.reduce((s: number, id: string) => s + (qaMap.get(id)?.marks || 3), 0) +
      longIds.reduce((s: number, id: string) => s + (qaMap.get(id)?.marks || 10), 0);

    const now = new Date().toISOString();
    const record: CustomExamPaper = {
      id: `cexam-${crypto.randomUUID().slice(0, 8)}`,
      title: title.slice(0, 160),
      classLevel: b.classLevel === '9' ? '9' : '10',
      subject: (typeof b.subject === 'string' && b.subject.trim() ? b.subject.trim() : 'biology') as SubjectId,
      board: (typeof b.board === 'string' && b.board.trim() ? b.board.trim() : 'BISE Hyderabad') as BoardName,
      examTypeMode: VALID_EXAM_MODES.includes(b.examTypeMode) ? b.examTypeMode : 'subject',
      difficultyMode:
        b.difficultyMode === 'adaptive' || VALID_DIFFICULTIES.includes(b.difficultyMode) || b.difficultyMode === 'full-board'
          ? b.difficultyMode
          : 'medium',
      chapterIds: Array.isArray(b.chapterIds) ? b.chapterIds.map(String).slice(0, 30) : [],
      durationMinutes: Math.max(10, Math.min(240, Number(b.durationMinutes) || 60)),
      passingPercentage: Math.max(20, Math.min(90, Number(b.passingPercentage) || 33)),
      mcqIds,
      shortIds,
      longIds,
      totalMarks: Math.max(1, totalMarks),
      instructions: typeof b.instructions === 'string' ? b.instructions.trim().slice(0, 1000) : '',
      ...(typeof b.startsAt === 'string' && b.startsAt.trim() ? { startsAt: b.startsAt.trim() } : {}),
      ...(typeof b.endsAt === 'string' && b.endsAt.trim() ? { endsAt: b.endsAt.trim() } : {}),
      isPublished: Boolean(b.isPublished),
      contentStatus: b.isPublished ? 'published' : 'draft',
      createdAt: now,
      updatedAt: now,
    };
    store.customExams = [record, ...(store.customExams || [])];
    deps.writeStore(store);
    res.status(201).json({ exam: { ...record, scheduleStatus: resolveScheduleStatus(record) } });
  });

  app.patch('/api/admin/exams/:id', deps.requireAdmin, (req, res) => {
    const b = req.body || {};
    const store = deps.readStore();
    const idx = (store.customExams || []).findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Custom examination not found.' });
      return;
    }
    const existing = store.customExams[idx];
    const nextPublished = typeof b.isPublished === 'boolean' ? b.isPublished : existing.isPublished;
    const updated: CustomExamPaper = {
      ...existing,
      ...(typeof b.title === 'string' && b.title.trim() ? { title: b.title.trim().slice(0, 160) } : {}),
      ...(typeof b.durationMinutes === 'number' ? { durationMinutes: Math.max(10, Math.min(240, b.durationMinutes)) } : {}),
      ...(typeof b.passingPercentage === 'number' ? { passingPercentage: Math.max(20, Math.min(90, b.passingPercentage)) } : {}),
      ...(typeof b.instructions === 'string' ? { instructions: b.instructions.trim().slice(0, 1000) } : {}),
      ...(b.startsAt !== undefined ? { startsAt: typeof b.startsAt === 'string' && b.startsAt.trim() ? b.startsAt.trim() : undefined } : {}),
      ...(b.endsAt !== undefined ? { endsAt: typeof b.endsAt === 'string' && b.endsAt.trim() ? b.endsAt.trim() : undefined } : {}),
      isPublished: nextPublished,
      contentStatus: nextPublished ? 'published' : 'draft',
      updatedAt: new Date().toISOString(),
    };
    store.customExams[idx] = updated;
    deps.writeStore(store);
    res.json({ exam: { ...updated, scheduleStatus: resolveScheduleStatus(updated) } });
  });

  app.delete('/api/admin/exams/:id', deps.requireAdmin, (req, res) => {
    const store = deps.readStore();
    const before = (store.customExams || []).length;
    store.customExams = (store.customExams || []).filter((e) => e.id !== req.params.id);
    if (store.customExams.length === before) {
      res.status(404).json({ error: 'Custom examination not found.' });
      return;
    }
    deps.writeStore(store);
    res.json({ ok: true });
  });
}
