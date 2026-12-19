import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPdfJsDocumentOptions, computeSafeDpr } from '../components/PdfInlineViewer';
import { cachePdfOffline, MAX_OFFLINE_CACHE_PDF_BYTES } from '../utils/offlineCache';

describe('PdfInlineViewer streaming configuration and canvas memory safety', () => {
  it('disables full-file HTTP streaming and auto-fetch while enabling bounded 206 range chunks', () => {
    const normalOpts = buildPdfJsDocumentOptions('/api/textbooks/file/tb-test.pdf', false);
    expect(normalOpts.disableRange).toBe(false);
    expect(normalOpts.disableStream).toBe(true);
    expect(normalOpts.disableAutoFetch).toBe(true);
    expect(normalOpts.rangeChunkSize).toBe(512 * 1024);
    expect(normalOpts.canvasMaxAreaInBytes).toBe(6_000_000 * 4);

    const lowBwOpts = buildPdfJsDocumentOptions('/api/textbooks/file/tb-test.pdf?mode=low-bandwidth', true);
    expect(lowBwOpts.disableRange).toBe(false);
    expect(lowBwOpts.disableStream).toBe(true);
    expect(lowBwOpts.disableAutoFetch).toBe(true);
    expect(lowBwOpts.rangeChunkSize).toBe(256 * 1024);
  });

  it('clamps canvas DPR safely for oversized viewports and high zoom levels', () => {
    expect(computeSafeDpr(600, 800)).toBeGreaterThanOrEqual(1);
    expect(computeSafeDpr(600, 800)).toBeLessThanOrEqual(2);

    // Oversized zoomed page (e.g. 4000x5200) must scale down below 1x rather than exceeding max pixels
    const dpr = computeSafeDpr(4000, 5200);
    expect(dpr).toBeGreaterThanOrEqual(0.75);
    expect(dpr).toBeLessThan(1);
  });
});

describe('offlineCache large PDF protection', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects PDFs larger than 150 MB via HEAD pre-check without downloading into browser RAM', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(null, {
        status: 200,
        headers: { 'content-length': String(MAX_OFFLINE_CACHE_PDF_BYTES + 1024) },
      })
    );

    const stubCache = {
      match: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
      keys: vi.fn(),
    };
    Object.defineProperty(window, 'caches', {
      configurable: true,
      value: {
        open: vi.fn().mockResolvedValue(stubCache),
        delete: vi.fn(),
      },
    });

    const res = await cachePdfOffline('/api/textbooks/file/tb-huge-200mb.pdf');
    expect(res.ok).toBe(false);
    expect(res.error).toContain('150 MB');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(stubCache.put).not.toHaveBeenCalled();
  });
});
