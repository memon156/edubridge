import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { detectSlowConnection } from '../utils/offlineCache';
import {
  deduplicateSyncQueue,
  formatBytes,
  isQuotaExceededError,
  type OfflineSyncQueueItem,
} from '../utils/offlineDb';

describe('Phase 2 offline utilities', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('formats byte counts clearly for offline storage UI', () => {
    expect(formatBytes(0)).toBe('0 KB');
    expect(formatBytes(-50)).toBe('0 KB');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(2.5 * 1024 * 1024)).toBe('2.50 MB');
  });

  it('detects QuotaExceededError across browser shapes', () => {
    expect(isQuotaExceededError({ name: 'QuotaExceededError' })).toBe(true);
    expect(isQuotaExceededError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' })).toBe(true);
    expect(isQuotaExceededError({ code: 22 })).toBe(true);
    expect(isQuotaExceededError({ code: 1014 })).toBe(true);
    expect(isQuotaExceededError(new Error('Storage quota exceeded while writing'))).toBe(true);
    expect(isQuotaExceededError(new Error('Network timeout'))).toBe(false);
    expect(isQuotaExceededError(null)).toBe(false);
  });

  it('detects slow connections via Network Information API', () => {
    vi.stubGlobal('navigator', { connection: { saveData: true, effectiveType: '4g' } });
    expect(detectSlowConnection()).toBe(true);

    vi.stubGlobal('navigator', { connection: { saveData: false, effectiveType: '3g' } });
    expect(detectSlowConnection()).toBe(true);

    vi.stubGlobal('navigator', { connection: { saveData: false, effectiveType: '2g' } });
    expect(detectSlowConnection()).toBe(true);

    vi.stubGlobal('navigator', { connection: { saveData: false, effectiveType: 'slow-2g' } });
    expect(detectSlowConnection()).toBe(true);

    vi.stubGlobal('navigator', { connection: { saveData: false, effectiveType: '4g' } });
    expect(detectSlowConnection()).toBe(false);

    vi.stubGlobal('navigator', {});
    expect(detectSlowConnection()).toBe(false);
  });

  it('deduplicates offline sync queue for notes, tasks, and chapter progress', () => {
    const createNote: OfflineSyncQueueItem = {
      queueId: 'q1',
      type: 'note_upsert',
      entityId: 'note-1',
      isCreate: true,
      note: {
        id: 'note-1',
        title: 'Draft 1',
        subject: 'biology',
        classLevel: '9',
        chapter: 'Ch 1',
        folder: 'General',
        tags: [],
        content: 'Initial note',
        createdAt: '2026-12-19T00:00:00.000Z',
        updatedAt: '2026-12-19T00:00:00.000Z',
      },
      createdAt: '2026-12-19T00:00:00.000Z',
    };
    const updateNote: OfflineSyncQueueItem = {
      queueId: 'q2',
      type: 'note_upsert',
      entityId: 'note-1',
      isCreate: false,
      note: {
        id: 'note-1',
        title: 'Draft 2',
        subject: 'biology',
        classLevel: '9',
        chapter: 'Ch 1',
        folder: 'General',
        tags: [],
        content: 'Updated note',
        createdAt: '2026-12-19T00:00:00.000Z',
        updatedAt: '2026-12-19T00:01:00.000Z',
      },
      createdAt: '2026-12-19T00:01:00.000Z',
    };

    const merged = deduplicateSyncQueue([createNote], updateNote);
    expect(merged).toHaveLength(1);
    expect(merged[0].isCreate).toBe(true);
    expect(merged[0].note?.title).toBe('Draft 2');

    const deleteNote: OfflineSyncQueueItem = {
      queueId: 'q3',
      type: 'note_delete',
      entityId: 'note-1',
      createdAt: '2026-12-19T00:02:00.000Z',
    };
    const afterDelete = deduplicateSyncQueue(merged, deleteNote);
    expect(afterDelete).toHaveLength(1);
    expect(afterDelete[0].type).toBe('note_delete');

    const prog1: OfflineSyncQueueItem = {
      queueId: 'p1',
      type: 'chapter_progress',
      entityId: 'workspace',
      createdAt: '2026-12-19T00:03:00.000Z',
    };
    const prog2: OfflineSyncQueueItem = {
      queueId: 'p2',
      type: 'chapter_progress',
      entityId: 'workspace',
      createdAt: '2026-12-19T00:04:00.000Z',
    };
    const withProg = deduplicateSyncQueue(afterDelete, prog1);
    const dedupProg = deduplicateSyncQueue(withProg, prog2);
    expect(dedupProg.filter((x) => x.type === 'chapter_progress')).toHaveLength(1);
    expect(dedupProg.find((x) => x.type === 'chapter_progress')?.queueId).toBe('p2');

    const taskCreate: OfflineSyncQueueItem = {
      queueId: 't1',
      type: 'task_upsert',
      entityId: 'task-9',
      isCreate: true,
      task: {
        id: 'task-9',
        title: 'Revise Ch 1',
        subject: 'biology',
        dueDate: '2026-12-20',
        completed: false,
        priority: 'high',
        source: 'manual',
        createdAt: '2026-12-19T00:05:00.000Z',
      },
      createdAt: '2026-12-19T00:05:00.000Z',
    };
    const taskDelete: OfflineSyncQueueItem = {
      queueId: 't2',
      type: 'task_delete',
      entityId: 'task-9',
      createdAt: '2026-12-19T00:06:00.000Z',
    };
    const afterTask = deduplicateSyncQueue(deduplicateSyncQueue([], taskCreate), taskDelete);
    expect(afterTask).toHaveLength(1);
    expect(afterTask[0].type).toBe('task_delete');
  });

  it('keeps service worker versioned caches, SKIP_WAITING prompt, offline fallback, and HTTP 206 range handling', () => {
    const swPath = path.resolve(process.cwd(), 'public/sw.js');
    const sw = fs.readFileSync(swPath, 'utf8');
    expect(sw).toMatch(/const CACHE_VERSION = 'v\d+';/);
    expect(sw).toContain('edubridge-shell-');
    expect(sw).toContain('edubridge-static-');
    expect(sw).toContain('edubridge-data-');
    expect(sw).toContain("const PDF_CACHE = 'edubridge-pdfs-v3';");
    expect(sw).toContain('/offline.html');
    expect(sw).toContain("event.data.type === 'SKIP_WAITING'");
    expect(sw).toContain('caches.delete(k)');
    expect(sw).toContain('buildRangeResponse');

    const offlineHtmlPath = path.resolve(process.cwd(), 'public/offline.html');
    expect(fs.existsSync(offlineHtmlPath)).toBe(true);
  });
});
