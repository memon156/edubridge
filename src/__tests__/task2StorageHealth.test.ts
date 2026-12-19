import { describe, expect, it } from 'vitest';
import {
  classifyPdfStorageLocation,
  isFirebaseStorageUrl,
  isLocalDiskPdfUrl,
  probePdfUrlHealth,
} from '../utils/firebaseStoragePdf';

describe('Task 2: Persistent PDF storage helpers', () => {
  it('classifies Firebase Storage, local-disk, external, and empty URLs accurately', () => {
    expect(
      isFirebaseStorageUrl(
        'https://firebasestorage.googleapis.com/v0/b/example.appspot.com/o/pdfs%2Ftextbooks%2Fbio.pdf?alt=media'
      )
    ).toBe(true);
    expect(
      classifyPdfStorageLocation(
        'https://firebasestorage.googleapis.com/v0/b/example.appspot.com/o/pdfs%2Fpapers%2Fp1.pdf?alt=media'
      )
    ).toBe('firebase-storage');

    expect(isLocalDiskPdfUrl('/api/textbooks/file/tb-123.pdf')).toBe(true);
    expect(isLocalDiskPdfUrl('/api/papers/file/p-123.pdf')).toBe(true);
    expect(isLocalDiskPdfUrl('/api/notes/file/n-123.pdf')).toBe(true);
    expect(isLocalDiskPdfUrl('https://firebasestorage.googleapis.com/v0/b/x/o/a.pdf')).toBe(false);
    expect(classifyPdfStorageLocation('/api/papers/file/p-123.pdf')).toBe('local-disk');

    expect(classifyPdfStorageLocation('https://example.org/sample.pdf')).toBe('external');
    expect(classifyPdfStorageLocation('')).toBe('none');
    expect(classifyPdfStorageLocation(undefined)).toBe('none');
  });

  it('returns none health result when URL is missing', async () => {
    const res = await probePdfUrlHealth('');
    expect(res.status).toBe('none');
    expect(res.latencyMs).toBe(0);
  });
});
