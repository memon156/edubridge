import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  PauseCircle,
  RotateCcw,
  Server,
  Upload,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { type BackgroundUploadJob, useUploads } from '../context/UploadContext';
import { formatFileSizeMb } from '../utils/uploadTextbookPdf';

function kindLabel(job: BackgroundUploadJob): string {
  const dt = job.detectedType;
  if (dt === 'past-paper' || job.kind === 'paper') return 'Past Papers';
  if (dt === 'notes') return 'Study Notes';
  if (job.kind === 'admin-textbook' || dt === 'textbook') return 'Book Library';
  return 'PDF Queue';
}

function statusBadgeStyle(status: BackgroundUploadJob['status']): string {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'Failed':
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
    case 'Uploaded':
    case 'Processing':
      return 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30';
    case 'Paused':
    case 'Cancelled':
      return 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/30';
    default:
      return 'bg-sky-500/15 text-sky-700 dark:text-[#28C7F7] border-[#28C7F7]/30';
  }
}

export const BackgroundUploadTray: React.FC = () => {
  const { uploads, cancelUpload, retryServerPdfJob, dismissUpload, clearFinishedUploads } = useUploads();
  const [collapsed, setCollapsed] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const navigate = useNavigate();

  if (uploads.length === 0) return null;

  const activeJobs = uploads.filter((u) => u.phase === 'uploading' || u.phase === 'finalizing');
  const finishedCount = uploads.length - activeJobs.length;
  const primaryActive = activeJobs[0];

  async function handleRetry(job: BackgroundUploadJob) {
    setRetryingId(job.id);
    await retryServerPdfJob(job.serverJobId || job.id);
    setRetryingId(null);
  }

  return (
    <aside
      aria-label="Background PDF uploads"
      className="fixed bottom-[4.5rem] end-3 lg:bottom-5 lg:end-5 z-40 w-[min(23rem,calc(100vw-1.5rem))] rounded-xl border border-slate-200 bg-white/95 shadow-xl backdrop-blur dark:border-[#1E3554] dark:bg-[#12243A]/95 text-slate-900 dark:text-[#F8FAFC] no-print"
    >
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200/80 dark:border-[#1E3554]">
        <div className="flex items-center gap-2 min-w-0">
          {activeJobs.length > 0 ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#28C7F7]" />
          ) : (
            <Upload className="h-4 w-4 shrink-0 text-emerald-500" />
          )}
          <span className="truncate text-xs font-bold tabular-nums">
            {activeJobs.length > 0
              ? `Processing ${activeJobs.length} ${activeJobs.length === 1 ? 'PDF' : 'PDFs'} · ${primaryActive?.percent ?? 0}%`
              : `${uploads.length} ${uploads.length === 1 ? 'upload' : 'uploads'} in tray`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/app/admin?tab=pdf-uploads')}
            className="rounded-md px-2 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-500/10 dark:text-[#28C7F7] whitespace-nowrap"
          >
            Queue
          </button>
          {finishedCount > 0 && !collapsed && (
            <button
              type="button"
              onClick={clearFinishedUploads}
              className="rounded-md px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D] dark:hover:text-white whitespace-nowrap"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand uploads panel' : 'Minimize uploads panel'}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]"
          >
            {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Job List */}
      {!collapsed && (
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E3554]">
          {uploads.map((job) => {
            const isUploadingChunks = job.phase === 'uploading';
            const isServerProcessing = job.phase === 'finalizing';
            const canResumeOrRetry =
              job.status === 'Failed' || job.status === 'Paused' || job.phase === 'error' || job.phase === 'cancelled';

            return (
              <div key={job.id} className="p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusBadgeStyle(
                          job.status
                        )}`}
                      >
                        {job.status}
                      </span>
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{job.title}</p>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                      {kindLabel(job)} · {job.fileName}
                      {job.pageCount ? ` · ${job.pageCount}p` : ''}
                    </p>
                  </div>

                  {isUploadingChunks ? (
                    <button
                      type="button"
                      onClick={() => cancelUpload(job.id)}
                      className="inline-flex items-center gap-1 shrink-0 rounded-md border border-slate-300 dark:border-[#1E3554] px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#0D1B2D] whitespace-nowrap"
                    >
                      <PauseCircle className="h-3 w-3" />
                      <span>Pause</span>
                    </button>
                  ) : (
                    !isServerProcessing && (
                      <button
                        type="button"
                        onClick={() => dismissUpload(job.id)}
                        aria-label="Dismiss upload item"
                        className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#0D1B2D]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )
                  )}
                </div>

                {isUploadingChunks && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                      <span>
                        {`${formatFileSizeMb(job.uploadedBytes)} / ${formatFileSizeMb(job.totalBytes)}${
                          job.speedMbps > 0 ? ` · ${job.speedMbps.toFixed(1)} MB/s` : ''
                        }`}
                      </span>
                      <span>{job.percent}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#0D1B2D]">
                      <div
                        className="h-full bg-[#28C7F7] transition-all duration-150"
                        style={{ width: `${job.percent}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-[#A8B7CA]">
                      Keep tab open until upload reaches 100% ({job.status === 'Pending' ? 'initializing' : '2 MB chunks'}).
                    </p>
                  </div>
                )}

                {isServerProcessing && (
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      <Server className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {job.status === 'Uploaded'
                          ? 'File received · queued for server indexing...'
                          : 'Extracting PDF text & publishing on server...'}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-[#A8B7CA]">
                      Safely on server — processing continues even if you minimize or close this browser.
                    </p>
                  </div>
                )}

                {job.phase === 'completed' && (
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Ready · {formatFileSizeMb(job.totalBytes)}
                        {job.detectedClass ? ` · Cl ${job.detectedClass}` : ''}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigate(job.targetRoute);
                        dismissUpload(job.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-[#28C7F7] px-2.5 py-1 text-[11px] font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                )}

                {canResumeOrRetry && (
                  <div className="flex items-start justify-between gap-2 text-[11px] text-rose-600 dark:text-rose-300">
                    <div className="flex items-start gap-1.5 min-w-0">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">{job.error || 'Upload interrupted.'}</span>
                    </div>
                    <button
                      type="button"
                      disabled={retryingId === job.id}
                      onClick={() => void handleRetry(job)}
                      className="inline-flex items-center gap-1 shrink-0 rounded-md bg-[#28C7F7] px-2.5 py-1 text-[11px] font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{retryingId === job.id ? '...' : 'Resume'}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};
