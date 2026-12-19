import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getPdfDownloadUrl, normalizeCacheUrl } from '../utils/offlineCache';

interface PdfInlineViewerProps {
  url: string;
  title: string;
  fileName?: string;
  lowBandwidth?: boolean;
  heightClass?: string;
}

function isRenderablePdfUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  if (rawUrl.startsWith('data:application/pdf') || rawUrl.startsWith('blob:')) return true;
  if (rawUrl.startsWith('/')) return true;
  try {
    const parsed = new URL(rawUrl, window.location.origin);
    if (parsed.origin === window.location.origin) return true;
    const host = parsed.hostname.toLowerCase();
    if (host.includes('firebasestorage.googleapis.com') || host.includes('storage.googleapis.com')) {
      return true;
    }
    return parsed.pathname.toLowerCase().endsWith('.pdf');
  } catch {
    return false;
  }
}

const MAX_CANVAS_PIXELS = 6_000_000;
const MAX_CANVAS_DIM = 3200;

export function computeSafeDpr(width: number, height: number): number {
  const rawDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  const dimLimit = Math.min(
    rawDpr,
    MAX_CANVAS_DIM / Math.max(1, width),
    MAX_CANVAS_DIM / Math.max(1, height),
    Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, width * height))
  );
  return Math.max(0.75, Math.min(rawDpr, dimLimit));
}

export function buildPdfJsDocumentOptions(url: string, lowBandwidth: boolean) {
  return {
    url,
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
    iccUrl: '/pdfjs/iccs/',
    rangeChunkSize: lowBandwidth ? 256 * 1024 : 512 * 1024,
    disableRange: false,
    // Keep disableStream true alongside disableAutoFetch so PDF.js aborts the full-file 200 GET
    // after reading Accept-Ranges/Content-Length and fetches only needed 206 byte ranges.
    disableStream: true,
    disableAutoFetch: true,
    useSystemFonts: true,
    canvasMaxAreaInBytes: MAX_CANVAS_PIXELS * 4,
  };
}

function formatMbLabel(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const PdfInlineViewer: React.FC<PdfInlineViewerProps> = ({
  url,
  title,
  fileName,
  lowBandwidth = false,
  heightClass = 'h-[65vh]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const prevBaseUrlRef = useRef<string>('');
  const loadStatsRef = useRef<{ startedAt: number; loadedBytes: number; totalBytes: number }>({
    startedAt: 0,
    loadedBytes: 0,
    totalBytes: 0,
  });
  const activeRenderRef = useRef<{
    task: RenderTask;
    settled: Promise<void>;
  } | null>(null);

  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [loadingDoc, setLoadingDoc] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);
  const [loadPct, setLoadPct] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [diagnosticNote, setDiagnosticNote] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.max(280, Math.min(820, window.innerWidth - 56)) : 720
  );

  const canRenderWithPdfJs = isRenderablePdfUrl(url);
  const baseUrl = normalizeCacheUrl(url);
  const downloadHref = getPdfDownloadUrl(url);

  // Measure viewport container width with debounce to avoid scrollbar-resize render storms
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let timer: number | null = null;
    const measure = () => {
      const next = Math.max(260, el.clientWidth - 24);
      setContainerWidth((prev) => (Math.abs(next - prev) > 12 ? next : prev));
    };

    measure();
    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (timer !== null) window.clearTimeout(timer);
            timer = window.setTimeout(measure, 140);
          })
        : null;
    ro?.observe(el);

    const onResize = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(measure, 140);
    };
    window.addEventListener('resize', onResize);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [fullscreen]);

  // Lazy-load legacy PDF.js and stream document on demand using HTTP 206 byte ranges
  useEffect(() => {
    const isSameBaseBook = prevBaseUrlRef.current === baseUrl;
    prevBaseUrlRef.current = baseUrl;

    if (!isSameBaseBook) {
      setPageNum(1);
      setPageInput('1');
      setZoom(1);
      setNumPages(0);
    }
    setErrorMsg('');
    setDiagnosticNote('');
    setLoadPct(null);

    if (!canRenderWithPdfJs) {
      setLoadingDoc(false);
      return;
    }

    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    const canvasEl = canvasRef.current;
    setLoadingDoc(true);

    const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    loadStatsRef.current = { startedAt, loadedBytes: 0, totalBytes: 0 };

    (async () => {
      try {
        const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
        if (cancelled) return;
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';

        const docOptions = buildPdfJsDocumentOptions(url, lowBandwidth);
        console.info('[PdfInlineViewer] load_start', {
          url,
          lowBandwidth,
          rangeChunkSize: docOptions.rangeChunkSize,
          disableRange: docOptions.disableRange,
          disableStream: docOptions.disableStream,
          disableAutoFetch: docOptions.disableAutoFetch,
        });

        loadingTask = pdfjsLib.getDocument(docOptions);
        loadingTaskRef.current = loadingTask;

        let lastLoggedPct = -20;
        loadingTask.onProgress = (progressData: { loaded: number; total?: number }) => {
          if (cancelled) return;
          const total = progressData.total || 0;
          loadStatsRef.current.loadedBytes = progressData.loaded;
          if (total > 0) {
            loadStatsRef.current.totalBytes = total;
            const pct = Math.min(100, Math.round((progressData.loaded / total) * 100));
            setLoadPct(pct);
            if (pct - lastLoggedPct >= 15 || lastLoggedPct < 0) {
              lastLoggedPct = pct;
              console.info('[PdfInlineViewer] progress', {
                url,
                loadedBytes: progressData.loaded,
                totalBytes: total,
                percent: pct,
              });
            }
          }
        };

        const doc = await loadingTask.promise;
        if (cancelled) {
          void doc.cleanup();
          void loadingTask.destroy();
          return;
        }
        if (pdfDocRef.current && pdfDocRef.current !== doc) {
          void pdfDocRef.current.cleanup();
        }
        pdfDocRef.current = doc;
        const metadataMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
        console.info('[PdfInlineViewer] metadata_ready', {
          url,
          numPages: doc.numPages,
          metadataMs,
          loadedBytes: loadStatsRef.current.loadedBytes,
          totalBytes: loadStatsRef.current.totalBytes,
        });
        setNumPages(doc.numPages);
        setPageNum((curr) => Math.max(1, Math.min(doc.numPages, curr)));
        setLoadingDoc(false);
      } catch (err: unknown) {
        if (cancelled) return;
        const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : 'Error';
        const status =
          err && typeof err === 'object' && 'status' in err ? Number((err as { status?: unknown }).status) : undefined;
        const raw = err instanceof Error ? err.message : 'Unable to open this PDF file.';
        console.error('[PdfInlineViewer] load_error', {
          url,
          name,
          status: Number.isFinite(status) ? status : undefined,
          message: raw,
          loadedBytes: loadStatsRef.current.loadedBytes,
          totalBytes: loadStatsRef.current.totalBytes,
        });

        const sizeNote =
          loadStatsRef.current.totalBytes > 0
            ? `File size: ${formatMbLabel(loadStatsRef.current.totalBytes)}`
            : '';
        const statusNote = Number.isFinite(status) ? `HTTP ${status}` : name;
        setDiagnosticNote([statusNote, sizeNote].filter(Boolean).join(' • '));

        const friendly =
          raw.includes('Missing PDF') || raw.includes('Unexpected server response') || raw.includes('404')
            ? 'This PDF file could not be loaded from the server. Check connection or try again.'
            : raw.includes('CORS') || raw.includes('Failed to fetch')
            ? 'Cross-origin restrictions prevented inline preview. Use Open in Browser Tab or Download PDF.'
            : raw;
        setErrorMsg(friendly);
        setLoadingDoc(false);
      }
    })();

    return () => {
      cancelled = true;
      if (pdfDocRef.current) {
        void pdfDocRef.current.cleanup();
        pdfDocRef.current = null;
      }
      if (loadingTaskRef.current) {
        void loadingTaskRef.current.destroy();
        loadingTaskRef.current = null;
      } else if (loadingTask) {
        void loadingTask.destroy();
      }
      if (canvasEl) {
        canvasEl.width = 0;
        canvasEl.height = 0;
      }
    };
  }, [url, baseUrl, lowBandwidth, canRenderWithPdfJs, reloadNonce]);

  // Render active PDF page sequentially onto canvas and release per-page decoded resources promptly
  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!doc || !canvas || loadingDoc || errorMsg || pageNum < 1 || pageNum > numPages) return;

    let cancelled = false;
    setRenderingPage(true);

    async function renderPage() {
      // Wait for any previous in-flight render on this canvas to finish cancelling so #canvasInUse is clean
      if (activeRenderRef.current) {
        try {
          activeRenderRef.current.task.cancel();
          await activeRenderRef.current.settled;
        } catch {
          // ignore
        }
      }
      if (cancelled || !doc || !canvas) return;

      const renderStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const page = await doc.getPage(pageNum);
      try {
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = containerWidth / Math.max(1, baseViewport.width);
        const scale = Math.max(0.35, fitScale * zoom);
        const viewport = page.getViewport({ scale });
        const dpr = computeSafeDpr(viewport.width, viewport.height);

        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.max(1, Math.floor(viewport.width))}px`;
        canvas.style.height = `${Math.max(1, Math.floor(viewport.height))}px`;

        const transform = dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined;
        const task = page.render({
          canvas,
          viewport,
          ...(transform ? { transform } : {}),
        });

        const settled = task.promise.then(
          () => undefined,
          () => undefined
        );
        activeRenderRef.current = { task, settled };

        await task.promise;
        if (activeRenderRef.current?.task === task) {
          activeRenderRef.current = null;
        }
        if (!cancelled) {
          const renderMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - renderStart);
          console.info('[PdfInlineViewer] page_rendered', {
            pageNum,
            numPages,
            renderMs,
            dpr: Number(dpr.toFixed(2)),
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
          });
          setRenderingPage(false);
        }
      } finally {
        try {
          page.cleanup();
        } catch {
          // ignore cleanup failures after cancelled render
        }
      }
    }

    renderPage().catch((err: unknown) => {
      if (cancelled) return;
      const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
      if (name === 'RenderingCancelledException') return;
      console.error('[PdfInlineViewer] render_error', {
        url,
        pageNum,
        name,
        message: err instanceof Error ? err.message : String(err),
      });
      setRenderingPage(false);
      setDiagnosticNote(`Page ${pageNum} • ${name || 'RenderError'}`);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to render this PDF page.');
    });

    return () => {
      cancelled = true;
      if (activeRenderRef.current) {
        activeRenderRef.current.task.cancel();
      }
    };
  }, [url, pageNum, numPages, zoom, containerWidth, loadingDoc, errorMsg]);

  function goToPage(nextPage: number) {
    if (!numPages) return;
    const clamped = Math.max(1, Math.min(numPages, nextPage));
    setPageNum(clamped);
    setPageInput(String(clamped));
  }

  function handlePageInputSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(pageNum));
    }
  }

  if (!canRenderWithPdfJs) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-3">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
          This PDF is hosted on an external portal ({title}). Open it directly in your browser tab:
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] touch-manipulation"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open External PDF</span>
          </a>
        </div>
      </div>
    );
  }

  const wrapperClass = fullscreen
    ? 'fixed inset-0 z-50 flex flex-col bg-[#07111F]'
    : 'rounded-xl border border-slate-200 bg-slate-100 dark:border-[#1E3554] dark:bg-[#07111F] overflow-hidden';

  const viewportHeightClass = fullscreen ? 'flex-1 min-h-0' : heightClass;

  return (
    <div className={wrapperClass}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pageNum <= 1 || loadingDoc}
            onClick={() => goToPage(pageNum - 1)}
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-[#1E3554] dark:text-slate-200 dark:hover:bg-[#12243A] touch-manipulation"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <form onSubmit={handlePageInputSubmit} className="inline-flex items-center gap-1 text-xs">
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={() => goToPage(parseInt(pageInput, 10) || pageNum)}
              disabled={loadingDoc || !numPages}
              className="w-12 min-h-[36px] rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-center font-mono text-xs font-semibold text-slate-900 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-white"
              aria-label="Page number"
            />
            <span className="text-slate-500 dark:text-[#A8B7CA] tabular-nums">
              / {numPages || '—'}
            </span>
          </form>

          <button
            type="button"
            disabled={!numPages || pageNum >= numPages || loadingDoc}
            onClick={() => goToPage(pageNum + 1)}
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-[#1E3554] dark:text-slate-200 dark:hover:bg-[#12243A] touch-manipulation"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-[#1E3554] dark:text-slate-200 dark:hover:bg-[#12243A] touch-manipulation"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="min-h-[38px] rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E3554] dark:text-slate-200 dark:hover:bg-[#12243A] tabular-nums touch-manipulation"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-[#1E3554] dark:text-slate-200 dark:hover:bg-[#12243A] touch-manipulation"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E3554] dark:text-slate-200 dark:hover:bg-[#12243A] touch-manipulation"
            aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen reader'}
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{fullscreen ? 'Exit' : 'Fullscreen'}</span>
          </button>

          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E3554] dark:text-slate-200 dark:hover:bg-[#12243A] touch-manipulation"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Full Tab</span>
          </a>

          <a
            href={downloadHref}
            download={fileName || undefined}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#28C7F7] px-2.5 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] touch-manipulation"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download</span>
          </a>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={containerRef}
        className={`${viewportHeightClass} w-full overflow-auto p-3 flex flex-col items-start sm:items-center`}
      >
        {loadingDoc ? (
          <div className="m-auto flex flex-col items-center gap-2 text-center py-12">
            <Loader2 className="h-7 w-7 animate-spin text-[#28C7F7]" />
            <p className="text-xs font-semibold text-slate-600 dark:text-[#A8B7CA] tabular-nums">
              {loadPct !== null ? `Streaming PDF (${loadPct}%)...` : 'Loading PDF pages...'}
            </p>
          </div>
        ) : errorMsg ? (
          <div className="m-auto w-full max-w-2xl space-y-4 py-2">
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-center space-y-3">
              <AlertCircle className="h-6 w-6 text-rose-500 mx-auto" />
              <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{errorMsg}</p>
              {diagnosticNote && (
                <p className="text-[11px] font-mono text-rose-600/80 dark:text-rose-300/80">{diagnosticNote}</p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] touch-manipulation"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Retry Reader</span>
                </button>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-slate-200 touch-manipulation"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open in Browser Tab</span>
                </a>
                <a
                  href={downloadHref}
                  download={fileName || undefined}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-slate-200 touch-manipulation"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download PDF</span>
                </a>
              </div>
            </div>
          </div>
        ) : (
          <div className="relative mx-auto shrink-0 shadow-lg rounded-lg overflow-hidden bg-white">
            {renderingPage && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70">
                <Loader2 className="h-5 w-5 animate-spin text-[#28C7F7]" />
              </div>
            )}
            <canvas ref={canvasRef} className="block" />
          </div>
        )}
      </div>
    </div>
  );
};
