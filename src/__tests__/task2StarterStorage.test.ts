import { afterEach, describe, expect, it } from 'vitest';
import {
  buildPdfInventoryExport,
  getFirebaseStorageAvailability,
  isFirebaseStorageUnavailable,
  markFirebaseStorageAvailable,
  markFirebaseStorageUnavailable,
  resetFirebaseStorageStatus,
  validateExternalPdfUrl,
} from '../utils/firebaseStoragePdf';

describe('Task 2: Starter-tier PDF storage fallback, external links & export', () => {
  afterEach(() => {
    resetFirebaseStorageStatus();
  });

  it('tracks Firebase Storage availability state across uploads', () => {
    expect(isFirebaseStorageUnavailable()).toBe(false);
    markFirebaseStorageUnavailable('storage/bucket-not-found', 'Bucket missing');
    expect(isFirebaseStorageUnavailable()).toBe(true);
    expect(getFirebaseStorageAvailability().lastErrorCode).toBe('storage/bucket-not-found');

    markFirebaseStorageAvailable();
    expect(isFirebaseStorageUnavailable()).toBe(false);
  });

  it('validates external PDF URLs and blocks unsafe schemes', () => {
    expect(validateExternalPdfUrl('https://example.org/textbook.pdf').valid).toBe(true);
    expect(validateExternalPdfUrl('http://archive.example.com/paper.pdf').valid).toBe(true);
    expect(validateExternalPdfUrl('javascript:alert(1)').valid).toBe(false);
    expect(validateExternalPdfUrl('data:application/pdf;base64,abc').valid).toBe(false);
    expect(validateExternalPdfUrl('not-a-url').valid).toBe(false);
    expect(validateExternalPdfUrl('').valid).toBe(false);
  });

  it('builds a structured PDF inventory export with accurate storage counts', () => {
    const out = buildPdfInventoryExport([
      { kind: 'textbook', id: 'tb-1', title: 'Bio 9', classLevel: '9', subject: 'biology', storageKind: 'local-disk', url: '/api/textbooks/file/a.pdf' },
      { kind: 'paper', id: 'p-1', title: 'Phy 9', classLevel: '9', subject: 'physics', storageKind: 'external', url: 'https://example.org/phy.pdf' },
      { kind: 'note', id: 'n-1', title: 'Chem 10', classLevel: '10', subject: 'chemistry', storageKind: 'firebase-storage', url: 'https://firebasestorage.googleapis.com/v0/b/x/o/n.pdf' },
    ]);
    expect(out.counts).toEqual({ total: 3, cloud: 1, localDisk: 1, external: 1, none: 0 });
    expect(out.records).toHaveLength(3);
    expect(typeof out.exportedAt).toBe('string');
  });
});
