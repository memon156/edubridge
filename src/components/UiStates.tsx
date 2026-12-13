import React from 'react';
import { AlertCircle, BookOpen } from 'lucide-react';

export const CardSkeleton: React.FC<{ count?: number; columns?: string }> = ({
  count = 4,
  columns = 'grid-cols-1 md:grid-cols-2',
}) => (
  <div className={`grid gap-4 ${columns}`} aria-busy="true" aria-label="Loading content">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] animate-pulse space-y-3"
      >
        <div className="h-3 w-32 rounded bg-slate-200 dark:bg-[#1E3554]" />
        <div className="h-5 w-3/4 rounded bg-slate-200 dark:bg-[#1E3554]" />
        <div className="h-3 w-full rounded bg-slate-100 dark:bg-[#0D1B2D]" />
        <div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-[#0D1B2D]" />
      </div>
    ))}
  </div>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-[#0D1B2D] dark:text-[#28C7F7]">
      <BookOpen className="h-5 w-5" />
    </div>
    <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">{title}</h3>
    <p className="mx-auto max-w-md text-xs text-slate-600 dark:text-[#A8B7CA] leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="inline-flex items-center justify-center rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-semibold text-[#07111F] hover:bg-[#38BDF8] transition-colors"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const ErrorBanner: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div
    role="alert"
    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-xs text-[#EF4444]"
  >
    <div className="flex items-center gap-2">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span className="font-medium">{message}</span>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="rounded-lg border border-[#EF4444]/40 px-3 py-1 font-semibold hover:bg-[#EF4444]/15"
      >
        Retry
      </button>
    )}
  </div>
);
