import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyPdfDeliveryError } from '../components/PdfInlineViewer';
import {
  buildPdfStoragePath,
  classifyPdfStorageError,
  isFirebaseStorageUrl,
  sanitizeStorageFileName,
} from '../utils/firebaseStoragePdf';
import { isCacheablePdfUrl, isFirebaseStoragePdfUrl } from '../utils/offlineCache';

describe('Phase 3 large PDF & Firebase Storage helpers', () => {
  it('recognizes persistent Firebase Storage and GCS PDF URLs', () => {
    const fbUrl =
      'https://firebasestorage.googleapis.com/v0/b/ornate-apogee-87jcg.firebasestorage.app/o/pdfs%2Ftextbooks%2Fbio9.pdf?alt=media&token=abc';
    const gcsUrl = 'https://storage.googleapis.com/my-bucket/pdfs/paper.pdf';

    expect(isFirebaseStorageUrl(fbUrl)).toBe(true);
    expect(isFirebaseStorageUrl(gcsUrl)).toBe(true);
    expect(isFirebaseStorageUrl('/api/papers/file/sample.pdf')).toBe(false);
    expect(isFirebaseStorageUrl('https://evil.example.com/fake.pdf')).toBe(false);

    expect(isFirebaseStoragePdfUrl(fbUrl)).toBe(true);
    expect(isCacheablePdfUrl(fbUrl)).toBe(true);
    expect(isCacheablePdfUrl('/api/textbooks/file/bio-9.pdf')).toBe(true);
    expect(isCacheablePdfUrl('https://evil.example.com/fake.pdf')).toBe(false);
  });

  it('builds safe deterministic Firebase Storage paths per document type', () => {
    expect(sanitizeStorageFileName('../../Sindh Board Bio (9)!.PDF')).toBe('Sindh-Board-Bio-9-.PDF');
    expect(buildPdfStoragePath('textbook', 'Biology 9 STBB.pdf', 'tb-bio-9')).toBe(
      'pdfs/textbooks/tb-bio-9-Biology-9-STBB.pdf'
    );
    expect(buildPdfStoragePath('past-paper', 'Physics 2024.pdf', 'paper-1')).toBe(
      'pdfs/papers/paper-1-Physics-2024.pdf'
    );
    expect(buildPdfStoragePath('notes', 'Chem Notes', 'note-42')).toBe(
      'pdfs/notes/note-42-Chem-Notes.pdf'
    );
  });

  it('classifies Firebase Storage upload errors with clear user messages', () => {
    const bucketMissing = classifyPdfStorageError({ code: 'storage/bucket-not-found' });
    expect(bucketMissing.isConfigurationIssue).toBe(true);
    expect(bucketMissing.userMessage).toMatch(/Firebase Storage is not enabled/i);

    const unauth = classifyPdfStorageError({ code: 'storage/unauthorized' });
    expect(unauth.isAuthIssue).toBe(true);
    expect(unauth.userMessage).toMatch(/permission denied/i);

    const canceled = classifyPdfStorageError({ code: 'storage/canceled' });
    expect(canceled.isCancelled).toBe(true);

    const retry = classifyPdfStorageError({ code: 'storage/retry-limit-exceeded' });
    expect(retry.userMessage).toMatch(/slow or dropped/i);
  });

  it('classifies PDF viewer delivery failures clearly', () => {
    expect(classifyPdfDeliveryError(new Error('Network down'), true).key).toBe('pdfErrorOffline');
    expect(classifyPdfDeliveryError({ name: 'MissingPDFException', status: 404, message: 'Missing PDF' }).key).toBe(
      'pdfErrorNotFound'
    );
    expect(classifyPdfDeliveryError({ name: 'UnexpectedResponseException', status: 403, message: 'Forbidden' }).key).toBe(
      'pdfErrorForbidden'
    );
    expect(classifyPdfDeliveryError(new Error('CORS policy blocked Failed to fetch')).key).toBe('pdfErrorCors');
    expect(classifyPdfDeliveryError({ name: 'TimeoutError', status: 504, message: 'Request timed out' }).key).toBe(
      'pdfErrorTimeout'
    );
    expect(classifyPdfDeliveryError(new Error('Unknown parser failure')).key).toBe('pdfErrorGeneric');
  });

  it('keeps hardened storage.rules restricting writes to verified admins and valid PDFs', () => {
    const rulesPath = path.resolve(process.cwd(), 'storage.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toContain('match /pdfs/{docType}/{fileName}');
    expect(rules).toContain('isAdmin()');
    expect(rules).toContain("application/pdf");
    expect(rules).toContain('500 * 1024 * 1024');
    expect(rules).toContain('allow read, write: if false;');
  });
});
