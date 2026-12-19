import React, { useEffect, useState } from 'react';
import { BookmarkCheck, HardDriveDownload, Loader2 } from 'lucide-react';
import { useEdu } from '../context/EduContext';
import {
  cachePdfOffline,
  isCacheablePdfUrl,
  isSameOriginPdfUrl,
  removePdfFromOfflineCache,
} from '../utils/offlineCache';
import {
  getOfflineItem,
  isQuotaExceededError,
  MAX_INDEXEDDB_BLOB_BYTES,
  removeOfflineItem,
  saveOfflineItem,
  type OfflineItemKind,
} from '../utils/offlineDb';

interface SaveOfflineButtonProps {
  id: string;
  kind: OfflineItemKind;
  title: string;
  subject: string;
  classLevel: string;
  board?: string;
  summary?: string;
  content?: string;
  sourceUrl?: string;
  fileName?: string;
  route?: string;
  compact?: boolean;
  className?: string;
  onStatusChange?: (saved: boolean) => void;
}

export const SaveOfflineButton: React.FC<SaveOfflineButtonProps> = ({
  id,
  kind,
  title,
  subject,
  classLevel,
  board = 'Sindh Board',
  summary,
  content,
  sourceUrl,
  fileName,
  route,
  compact = false,
  className = '',
  onStatusChange,
}) => {
  const { t } = useEdu();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    const check = () => {
      void getOfflineItem(id).then((item) => {
        if (active) setSaved(Boolean(item));
      });
    };
    check();
    window.addEventListener('edubridge:offline-items-changed', check);
    return () => {
      active = false;
      window.removeEventListener('edubridge:offline-items-changed', check);
    };
  }, [id]);

  async function handleToggle() {
    if (busy) return;
    setErrorMsg('');
    setBusy(true);

    try {
      if (saved) {
        await removeOfflineItem(id);
        if (sourceUrl && isSameOriginPdfUrl(sourceUrl)) {
          await removePdfFromOfflineCache(sourceUrl);
        }
        setSaved(false);
        onStatusChange?.(false);
        return;
      }

      let blob: Blob | undefined;
      let mimeType: string | undefined;

      if (sourceUrl && isCacheablePdfUrl(sourceUrl)) {
        const sameOrigin = isSameOriginPdfUrl(sourceUrl);
        try {
          let knownLen = 0;
          try {
            const headRes = await fetch(sourceUrl, {
              method: 'HEAD',
              ...(sameOrigin ? { credentials: 'same-origin' as const } : { mode: 'cors' as const }),
            });
            knownLen = Number(headRes.headers.get('content-length') || 0);
          } catch {
            // Some buckets disallow HEAD; proceed directly to GET
          }
          if (Number.isFinite(knownLen) && knownLen > MAX_INDEXEDDB_BLOB_BYTES) {
            setErrorMsg(t('offlineFileTooLarge'));
            return;
          }
          const res = await fetch(
            sourceUrl,
            sameOrigin ? { credentials: 'same-origin' } : { mode: 'cors' }
          );
          if (!res.ok) {
            if (!content && !summary) {
              setErrorMsg(res.status === 404 ? t('pdfErrorNotFound') : t('offlineSaveFailed'));
              return;
            }
          } else {
            const fetchedBlob = await res.blob();
            if (fetchedBlob.size > MAX_INDEXEDDB_BLOB_BYTES) {
              setErrorMsg(t('offlineFileTooLarge'));
              return;
            }
            blob = fetchedBlob;
            mimeType = fetchedBlob.type || 'application/pdf';
            // Also keep SW PDF cache warm for same-origin range streaming
            if (sameOrigin) {
              void cachePdfOffline(sourceUrl);
            }
          }
        } catch {
          // If offline or CORS blocks download, still allow saving metadata/text content when available
          if (!content && !summary) {
            setErrorMsg(sameOrigin ? t('offlineSaveFailed') : t('pdfErrorCors'));
            return;
          }
        }
      }

      const result = await saveOfflineItem({
        id,
        kind,
        title,
        subject,
        classLevel,
        board,
        summary,
        content,
        blob,
        mimeType,
        fileName,
        sourceUrl,
        route,
      });

      if (!result.ok) {
        setErrorMsg(result.quotaExceeded ? t('storageFullError') : result.error || t('offlineSaveFailed'));
        return;
      }

      setSaved(true);
      onStatusChange?.(true);
    } catch (err) {
      setErrorMsg(isQuotaExceededError(err) ? t('storageFullError') : t('offlineSaveFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={handleToggle}
        className={`inline-flex min-h-[44px] sm:min-h-[34px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 ${
          saved
            ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            : 'border-slate-200 dark:border-[#1E3554] text-slate-700 dark:text-[#A8B7CA] hover:bg-slate-50 dark:hover:bg-[#0D1B2D]'
        } ${className}`}
        title={saved ? t('removeOffline') : t('saveOffline')}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
        ) : saved ? (
          <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <HardDriveDownload className="h-3.5 w-3.5 shrink-0" />
        )}
        {!compact && <span>{busy ? t('savingOffline') : saved ? t('savedOfflineBadge') : t('saveOffline')}</span>}
      </button>
      {errorMsg && (
        <span role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400 max-w-xs leading-snug">
          {errorMsg}
        </span>
      )}
    </div>
  );
};
