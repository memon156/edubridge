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

function computeSafeDpr(width: number, height: number): number {
  const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
  const maxDim = 3200;
  const maxPixels = 6_000_000;
  const dimLimit = Math.min(
    rawDpr,
    maxDim / Math.max(1, width),
    maxDim / Math.max(1, height),
    Math.sqrt(maxPixels / Math.max(1, width * height))
  );
  return Math.max(1, Math.min(rawDpr, dimLimit));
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
  const prevBaseUrlRef = useRef<string>('');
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

  // Lazy-load legacy PDF.js and stream document with CMaps/StandardFonts/WASM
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
    setLoadPct(null);

    if (!canRenderWithPdfJs) {
      setLoadingDoc(false);
      return;
    }

    let cancelled = false;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    setLoadingDoc(true);

    (async () => {
      try {
        const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf.mjs');
        if (cancelled) return;
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';

        loadingTask = pdfjsLib.getDocument({
          url,
          cMapUrl: '/pdfjs/cmaps/',
          cMapPacked: true,
          standardFontDataUrl: '/pdfjs/standard_fonts/',
          wasmUrl: '/pdfjs/wasm/',
          iccUrl: '/pdfjs/iccs/',
          rangeChunkSize: lowBandwidth ? 512 * 1024 : 1024 * 1024,
          disableAutoFetch: true,
          disableStream: false,
          useSystemFonts: true,
        });

        loadingTask.onProgress = (progressData: { loaded: number; total?: number }) => {
          if (cancelled) return;
          if (progressData.total && progressData.total > 0) {
            const pct = Math.min(100, Math.round((progressData.loaded / progressData.total) * 100));
            setLoadPct(pct);
          }
        };

        const doc = await loadingTask.promise;
        if (cancelled) {
          void doc.cleanup();
          return;
        }
        if (pdfDocRef.current && pdfDocRef.current !== doc) {
          void pdfDocRef.current.cleanup();
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setPageNum((curr) => Math.max(1, Math.min(doc.numPages, curr)));
        setLoadingDoc(false);
      } catch (err: unknown) {
        if (cancelled) return;
        const raw = err instanceof Error ? err.message : 'Unable to open this PDF file.';
        const friendly =
          raw.includes('Missing PDF') || raw.includes('Unexpected server response') || raw.includes('404')
            ? 'This PDF file could not be loaded from the server.'
            : raw.includes('CORS') || raw.includes('Failed to fetch')
            ? 'Cross-origin restrictions prevented inline preview. Use Open in New Tab or Download PDF.'
            : raw;
        setErrorMsg(friendly);
        setLoadingDoc(false);
      }
    })();

    return () => {
      cancelled = true;
      if (loadingTask) {
        void loadingTask.destroy();
      }
      if (pdfDocRef.current) {
        void pdfDocRef.current.cleanup();
        pdfDocRef.current = null;
      }
    };
  }, [url, baseUrl, lowBandwidth, canRenderWithPdfJs, reloadNonce]);

  // Render active PDF page sequentially onto canvas using PDF.js v6 transform param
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

      const page = await doc.getPage(pageNum);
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
        setRenderingPage(false);
      }
    }

    renderPage().catch((err: unknown) => {
      if (cancelled) return;
      const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
      if (name === 'RenderingCancelledException') return;
      setRenderingPage(false);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to render this PDF page.');
    });

    return () => {
      cancelled = true;
      if (activeRenderRef.current) {
        activeRenderRef.current.task.cancel();
      }
    };
  }, [pageNum, numPages, zoom, containerWidth, loadingDoc, errorMsg]);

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
            <object
              data={url}
              type="application/pdf"
              aria-label={title}
              className="hidden md:block w-full h-[52vh] rounded-xl border border-slate-200 dark:border-[#1E3554] bg-white"
            >
              <div className="p-4 text-center text-xs text-slate-500 dark:text-[#A8B7CA]">
                Use &ldquo;Open in Browser Tab&rdquo; or &ldquo;Download PDF&rdquo; above to view {title}.
              </div>
            </object>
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
