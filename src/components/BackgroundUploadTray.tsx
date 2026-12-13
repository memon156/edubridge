import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { type BackgroundUploadJob, useUploads } from '../context/UploadContext';
import { formatFileSizeMb } from '../utils/uploadTextbookPdf';

function kindLabel(kind: BackgroundUploadJob['kind']): string {
  if (kind === 'paper') return 'Past Papers';
  if (kind === 'admin-textbook') return 'Admin Library';
  return 'Book Library';
}

export const BackgroundUploadTray: React.FC = () => {
  const { uploads, cancelUpload, dismissUpload, clearFinishedUploads } = useUploads();
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();

  if (uploads.length === 0) return null;

  const activeJobs = uploads.filter((u) => u.phase === 'uploading' || u.phase === 'finalizing');
  const finishedCount = uploads.length - activeJobs.length;
  const primaryActive = activeJobs[0];

  return (
    <aside
      aria-label="Background uploads"
      className="fixed bottom-[4.5rem] end-3 lg:bottom-5 lg:end-5 z-40 w-[min(22rem,calc(100vw-1.5rem))] rounded-xl border border-slate-200 bg-white/95 shadow-xl backdrop-blur dark:border-[#1E3554] dark:bg-[#12243A]/95 text-slate-900 dark:text-[#F8FAFC] no-print"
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
              ? `Uploading ${activeJobs.length} ${activeJobs.length === 1 ? 'file' : 'files'} · ${primaryActive?.percent ?? 0}%`
              : `${uploads.length} ${uploads.length === 1 ? 'upload' : 'uploads'} finished`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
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
        <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E3554]">
          {uploads.map((job) => {
            const isActive = job.phase === 'uploading' || job.phase === 'finalizing';
            return (
              <div key={job.id} className="p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-white">{job.title}</p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                      {kindLabel(job.kind)} · {job.fileName}
                    </p>
                  </div>

                  {isActive ? (
                    <button
                      type="button"
                      onClick={() => cancelUpload(job.id)}
                      className="shrink-0 rounded-md border border-rose-500/40 px-2 py-0.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400 whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => dismissUpload(job.id)}
                      aria-label="Dismiss upload item"
                      className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-[#0D1B2D]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {isActive && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                      <span>
                        {job.phase === 'finalizing'
                          ? 'Finalizing on server...'
                          : `${formatFileSizeMb(job.uploadedBytes)} / ${formatFileSizeMb(job.totalBytes)}${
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
                  </div>
                )}

                {job.phase === 'completed' && (
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Ready · {formatFileSizeMb(job.totalBytes)}</span>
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

                {(job.phase === 'error' || job.phase === 'cancelled') && (
                  <div className="flex items-start gap-1.5 text-[11px] text-rose-600 dark:text-rose-300">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{job.error || 'Upload did not complete.'}</span>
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
