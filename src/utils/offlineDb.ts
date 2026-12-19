import type { StudentNote, StudyTask } from '../types/edu';

export type OfflineItemKind = 'paper' | 'note' | 'chapter';

export interface OfflineSavedItem {
  id: string;
  kind: OfflineItemKind;
  title: string;
  subject: string;
  classLevel: string;
  board: string;
  savedAt: string;
  summary?: string;
  content?: string;
  blob?: Blob;
  mimeType?: string;
  fileName?: string;
  sourceUrl?: string;
  sizeBytes: number;
  route?: string;
}

export type OfflineSyncActionType =
  | 'note_upsert'
  | 'note_delete'
  | 'task_upsert'
  | 'task_delete'
  | 'chapter_progress';

export interface OfflineSyncQueueItem {
  queueId: string;
  type: OfflineSyncActionType;
  entityId: string;
  isCreate?: boolean;
  note?: StudentNote;
  task?: StudyTask;
  createdAt: string;
}

const DB_NAME = 'edubridge-offline-db';
const DB_VERSION = 1;
const ITEMS_STORE = 'savedItems';
const QUEUE_STORE = 'syncQueue';
const QUEUE_FALLBACK_KEY = 'edubridge_offline_sync_queue_v1';

export const MAX_INDEXEDDB_BLOB_BYTES = 100 * 1024 * 1024;

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && /quota|storage.*full|disk.*full/i.test(e.message))
  );
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimateItemBytes(item: Omit<OfflineSavedItem, 'sizeBytes'>): number {
  const blobSize = item.blob ? item.blob.size : 0;
  const textPayload = `${item.title}${item.summary || ''}${item.content || ''}${item.sourceUrl || ''}`;
  const textSize = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(textPayload).byteLength : textPayload.length * 2;
  return blobSize + textSize;
}

export function deduplicateSyncQueue(
  existing: OfflineSyncQueueItem[],
  incoming: OfflineSyncQueueItem
): OfflineSyncQueueItem[] {
  if (incoming.type === 'chapter_progress') {
    // Only need the latest workspace progress marker
    return [...existing.filter((item) => item.type !== 'chapter_progress'), incoming];
  }
  if (incoming.type === 'note_delete') {
    const filtered = existing.filter(
      (item) => !((item.type === 'note_upsert' || item.type === 'note_delete') && item.entityId === incoming.entityId)
    );
    return [...filtered, incoming];
  }
  if (incoming.type === 'note_upsert') {
    const prior = existing.find((item) => item.type === 'note_upsert' && item.entityId === incoming.entityId);
    const filtered = existing.filter(
      (item) => !(item.type === 'note_upsert' && item.entityId === incoming.entityId)
    );
    return [
      ...filtered,
      {
        ...incoming,
        isCreate: prior?.isCreate ? true : incoming.isCreate,
      },
    ];
  }
  if (incoming.type === 'task_delete') {
    const filtered = existing.filter(
      (item) => !((item.type === 'task_upsert' || item.type === 'task_delete') && item.entityId === incoming.entityId)
    );
    return [...filtered, incoming];
  }
  if (incoming.type === 'task_upsert') {
    const prior = existing.find((item) => item.type === 'task_upsert' && item.entityId === incoming.entityId);
    const filtered = existing.filter(
      (item) => !(item.type === 'task_upsert' && item.entityId === incoming.entityId)
    );
    return [
      ...filtered,
      {
        ...incoming,
        isCreate: prior?.isCreate ? true : incoming.isCreate,
      },
    ];
  }
  return [...existing, incoming];
}

function isIndexedDbSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbSupported()) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(ITEMS_STORE)) {
        const itemsStore = db.createObjectStore(ITEMS_STORE, { keyPath: 'id' });
        itemsStore.createIndex('kind', 'kind', { unique: false });
        itemsStore.createIndex('savedAt', 'savedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(QUEUE_STORE)) {
        const queueStore = db.createObjectStore(QUEUE_STORE, { keyPath: 'queueId' });
        queueStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline database.'));
  });
}

function dispatchOfflineEvent(name: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(name));
  }
}

export async function saveOfflineItem(
  item: Omit<OfflineSavedItem, 'savedAt' | 'sizeBytes'> & { savedAt?: string }
): Promise<{ ok: boolean; error?: string; quotaExceeded?: boolean; item?: OfflineSavedItem }> {
  const fullItem: OfflineSavedItem = {
    ...item,
    savedAt: item.savedAt || new Date().toISOString(),
    sizeBytes: estimateItemBytes({
      ...item,
      savedAt: item.savedAt || new Date().toISOString(),
    }),
  };

  if (fullItem.blob && fullItem.blob.size > MAX_INDEXEDDB_BLOB_BYTES) {
    return {
      ok: false,
      quotaExceeded: true,
      error: `This file (${formatBytes(fullItem.blob.size)}) exceeds the ${formatBytes(MAX_INDEXEDDB_BLOB_BYTES)} offline storage limit.`,
    };
  }

  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ITEMS_STORE, 'readwrite');
      tx.objectStore(ITEMS_STORE).put(fullItem);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Could not save item offline.'));
      tx.onabort = () => reject(tx.error || new Error('Offline save was aborted.'));
    });
    db.close();
    dispatchOfflineEvent('edubridge:offline-items-changed');
    return { ok: true, item: fullItem };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      return {
        ok: false,
        quotaExceeded: true,
        error: 'Device storage is full. Open Saved Offline to remove older items and free up space.',
      };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save this item offline.',
    };
  }
}

export async function getOfflineItem(id: string): Promise<OfflineSavedItem | null> {
  if (!isIndexedDbSupported()) return null;
  try {
    const db = await openOfflineDb();
    const res = await new Promise<OfflineSavedItem | null>((resolve, reject) => {
      const tx = db.transaction(ITEMS_STORE, 'readonly');
      const req = tx.objectStore(ITEMS_STORE).get(id);
      req.onsuccess = () => resolve((req.result as OfflineSavedItem | undefined) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function listOfflineItems(kind?: OfflineItemKind): Promise<OfflineSavedItem[]> {
  if (!isIndexedDbSupported()) return [];
  try {
    const db = await openOfflineDb();
    const items = await new Promise<OfflineSavedItem[]>((resolve, reject) => {
      const tx = db.transaction(ITEMS_STORE, 'readonly');
      const store = tx.objectStore(ITEMS_STORE);
      const req = kind ? store.index('kind').getAll(kind) : store.getAll();
      req.onsuccess = () => resolve((req.result as OfflineSavedItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
}

export async function removeOfflineItem(id: string): Promise<void> {
  if (!isIndexedDbSupported()) return;
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ITEMS_STORE, 'readwrite');
      tx.objectStore(ITEMS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    dispatchOfflineEvent('edubridge:offline-items-changed');
  } catch {
    // ignore
  }
}

export async function clearAllOfflineItems(): Promise<void> {
  if (!isIndexedDbSupported()) return;
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(ITEMS_STORE, 'readwrite');
      tx.objectStore(ITEMS_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    dispatchOfflineEvent('edubridge:offline-items-changed');
  } catch {
    // ignore
  }
}

export async function getOfflineStorageUsage(): Promise<{
  itemCount: number;
  usedBytes: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
}> {
  const items = await listOfflineItems();
  const usedBytes = items.reduce((sum, it) => sum + (it.sizeBytes || 0), 0);
  let browserUsageBytes: number | null = null;
  let browserQuotaBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') browserUsageBytes = est.usage;
      if (typeof est.quota === 'number') browserQuotaBytes = est.quota;
    } catch {
      // ignore
    }
  }
  return {
    itemCount: items.length,
    usedBytes,
    browserUsageBytes,
    browserQuotaBytes,
  };
}

// =========================================================================
// Offline Sync Queue (notes, tasks, and chapter progress queued offline)
// =========================================================================

function readFallbackQueue(): OfflineSyncQueueItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_FALLBACK_KEY);
    return raw ? (JSON.parse(raw) as OfflineSyncQueueItem[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackQueue(items: OfflineSyncQueueItem[]): void {
  try {
    localStorage.setItem(QUEUE_FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export async function listOfflineSyncQueue(): Promise<OfflineSyncQueueItem[]> {
  if (!isIndexedDbSupported()) {
    return readFallbackQueue();
  }
  try {
    const db = await openOfflineDb();
    const items = await new Promise<OfflineSyncQueueItem[]>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readonly');
      const req = tx.objectStore(QUEUE_STORE).getAll();
      req.onsuccess = () => resolve((req.result as OfflineSyncQueueItem[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return readFallbackQueue();
  }
}

export async function enqueueOfflineSync(
  action: Omit<OfflineSyncQueueItem, 'queueId' | 'createdAt'>
): Promise<OfflineSyncQueueItem[]> {
  const incoming: OfflineSyncQueueItem = {
    ...action,
    queueId: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
  };
  const current = await listOfflineSyncQueue();
  const next = deduplicateSyncQueue(current, incoming);

  if (!isIndexedDbSupported()) {
    writeFallbackQueue(next);
    dispatchOfflineEvent('edubridge:sync-queue-changed');
    return next;
  }

  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      const store = tx.objectStore(QUEUE_STORE);
      store.clear();
      for (const item of next) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    writeFallbackQueue(next);
  }
  dispatchOfflineEvent('edubridge:sync-queue-changed');
  return next;
}

export async function removeOfflineSyncItem(queueId: string): Promise<void> {
  if (!isIndexedDbSupported()) {
    const next = readFallbackQueue().filter((x) => x.queueId !== queueId);
    writeFallbackQueue(next);
    dispatchOfflineEvent('edubridge:sync-queue-changed');
    return;
  }
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      tx.objectStore(QUEUE_STORE).delete(queueId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    dispatchOfflineEvent('edubridge:sync-queue-changed');
  } catch {
    const next = readFallbackQueue().filter((x) => x.queueId !== queueId);
    writeFallbackQueue(next);
    dispatchOfflineEvent('edubridge:sync-queue-changed');
  }
}

export async function clearOfflineSyncQueue(): Promise<void> {
  writeFallbackQueue([]);
  if (!isIndexedDbSupported()) {
    dispatchOfflineEvent('edubridge:sync-queue-changed');
    return;
  }
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(QUEUE_STORE, 'readwrite');
      tx.objectStore(QUEUE_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    dispatchOfflineEvent('edubridge:sync-queue-changed');
  } catch {
    // ignore
  }
}
