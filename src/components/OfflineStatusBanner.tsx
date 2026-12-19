import React, { useEffect, useState } from 'react';
import { CloudOff, RefreshCw, Wifi, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useEdu } from '../context/EduContext';
import {
  detectSlowConnection,
  dismissLowBandwidthSuggestion,
  hasLowBandwidthPreference,
  isLowBandwidthSuggestionDismissed,
} from '../utils/offlineCache';

export const OfflineStatusBanner: React.FC = () => {
  const { t, isOnline, pendingSyncCount, syncStatus, flushOfflineSyncQueue, lowBandwidth, setLowBandwidth, authSession } =
    useEdu();
  const [showSlowPrompt, setShowSlowPrompt] = useState(false);

  useEffect(() => {
    const check = () => {
      if (!lowBandwidth && !hasLowBandwidthPreference() && !isLowBandwidthSuggestionDismissed() && detectSlowConnection()) {
        setShowSlowPrompt(true);
      } else {
        setShowSlowPrompt(false);
      }
    };
    check();
    const conn = (navigator as Navigator & { connection?: EventTarget }).connection;
    conn?.addEventListener?.('change', check);
    return () => {
      conn?.removeEventListener?.('change', check);
    };
  }, [lowBandwidth]);

  const showOfflineBar = !isOnline;
  const showPendingBar = isOnline && pendingSyncCount > 0 && Boolean(authSession);

  if (!showOfflineBar && !showPendingBar && !showSlowPrompt) return null;

  return (
    <div className="space-y-2 mb-4 no-print">
      {showOfflineBar && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/12 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <CloudOff className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div className="min-w-0">
              <p className="font-bold">{t('offlineBannerTitle')}</p>
              <p className="text-[11px] opacity-90">
                {t('offlineBannerDesc')}
                {pendingSyncCount > 0 ? ` (${pendingSyncCount} ${t('pendingChangesQueued')})` : ''}
              </p>
            </div>
          </div>
          <Link
            to="/app/saved-offline"
            className="inline-flex min-h-[44px] sm:min-h-[34px] items-center rounded-lg border border-amber-500/40 bg-white/80 dark:bg-[#0D1B2D] px-3 py-1.5 font-semibold text-amber-900 dark:text-amber-200 hover:bg-white whitespace-nowrap shrink-0"
          >
            {t('savedOffline')}
          </Link>
        </div>
      )}

      {showPendingBar && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-900 dark:text-sky-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <RefreshCw className={`h-4 w-4 shrink-0 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            <span>
              {syncStatus === 'syncing'
                ? t('syncingQueuedChanges')
                : `${pendingSyncCount} ${t('pendingChangesQueued')}`}
            </span>
          </div>
          <button
            type="button"
            disabled={syncStatus === 'syncing'}
            onClick={() => void flushOfflineSyncQueue()}
            className="inline-flex min-h-[44px] sm:min-h-[32px] items-center rounded-lg bg-[#28C7F7] px-3 py-1 font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60 whitespace-nowrap"
          >
            {t('syncNow')}
          </button>
        </div>
      )}

      {showSlowPrompt && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3.5 py-2.5 text-xs text-slate-800 dark:text-sky-100"
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Wifi className="h-4 w-4 shrink-0 text-sky-600 dark:text-[#28C7F7]" />
            <span>{t('slowConnectionPrompt')}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLowBandwidth(true);
                setShowSlowPrompt(false);
              }}
              className="inline-flex min-h-[44px] sm:min-h-[34px] items-center rounded-lg bg-[#28C7F7] px-3 py-1.5 font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap"
            >
              {t('enableLowBandwidth')}
            </button>
            <button
              type="button"
              aria-label={t('close')}
              onClick={() => {
                dismissLowBandwidthSuggestion();
                setShowSlowPrompt(false);
              }}
              className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center rounded-lg border border-slate-300 dark:border-[#1E3554] text-slate-600 dark:text-[#A8B7CA]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
