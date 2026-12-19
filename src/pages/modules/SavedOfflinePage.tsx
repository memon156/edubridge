import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  FileText,
  HardDrive,
  NotebookPen,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PdfInlineViewer } from '../../components/PdfInlineViewer';
import { useEdu } from '../../context/EduContext';
import {
  clearAllOfflineItems,
  formatBytes,
  getOfflineStorageUsage,
  listOfflineItems,
  listOfflineSyncQueue,
  removeOfflineItem,
  type OfflineItemKind,
  type OfflineSavedItem,
  type OfflineSyncQueueItem,
} from '../../utils/offlineDb';

export const SavedOfflinePage: React.FC = () => {
  const { t, isOnline, pendingSyncCount, flushOfflineSyncQueue, syncStatus, authSession, lowBandwidth } = useEdu();
  const navigate = useNavigate();

  const [items, setItems] = useState<OfflineSavedItem[]>([]);
  const [queueItems, setQueueItems] = useState<OfflineSyncQueueItem[]>([]);
  const [filterKind, setFilterKind] = useState<'all' | OfflineItemKind>('all');
  const [storage, setStorage] = useState<{
    itemCount: number;
    usedBytes: number;
    browserUsageBytes: number | null;
    browserQuotaBytes: number | null;
  }>({ itemCount: 0, usedBytes: 0, browserUsageBytes: null, browserQuotaBytes: null });

  const [openItem, setOpenItem] = useState<OfflineSavedItem | null>(null);
  const [openBlobUrl, setOpenBlobUrl] = useState<string>('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const loadData = async () => {
    const [saved, usage, queue] = await Promise.all([
      listOfflineItems(),
      getOfflineStorageUsage(),
      listOfflineSyncQueue(),
    ]);
    setItems(saved);
    setStorage(usage);
    setQueueItems(queue);
  };

  useEffect(() => {
    void loadData();
    const onChanged = () => void loadData();
    window.addEventListener('edubridge:offline-items-changed', onChanged);
    window.addEventListener('edubridge:sync-queue-changed', onChanged);
    return () => {
      window.removeEventListener('edubridge:offline-items-changed', onChanged);
      window.removeEventListener('edubridge:sync-queue-changed', onChanged);
    };
  }, []);

  useEffect(() => {
    if (!openItem?.blob) {
      setOpenBlobUrl('');
      return;
    }
    const url = URL.createObjectURL(openItem.blob);
    setOpenBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [openItem]);

  const filtered = useMemo(
    () => items.filter((item) => filterKind === 'all' || item.kind === filterKind),
    [items, filterKind]
  );

  const quotaPct = useMemo(() => {
    if (!storage.browserQuotaBytes || storage.browserQuotaBytes <= 0) return null;
    const used = storage.browserUsageBytes ?? storage.usedBytes;
    return Math.min(100, Math.max(0.5, (used / storage.browserQuotaBytes) * 100));
  }, [storage]);

  const kindLabel = (kind: OfflineItemKind) => {
    if (kind === 'paper') return t('paper');
    if (kind === 'note') return t('note');
    return t('chapterLabel');
  };

  const KindIcon = ({ kind }: { kind: OfflineItemKind }) => {
    if (kind === 'paper') return <FileText className="h-4 w-4 text-sky-600 dark:text-[#28C7F7]" />;
    if (kind === 'note') return <NotebookPen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    return <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />;
  };

  return (
    <div className="space-y-6">
      {/* Header & Storage Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-[#28C7F7]">
              <HardDrive className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {t('savedOffline')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                {t('savedOfflineSubtitle')}
              </p>
            </div>
          </div>

          {items.length > 0 && (
            <div className="flex items-center gap-2">
              {confirmClearAll ? (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await clearAllOfflineItems();
                      setConfirmClearAll(false);
                      setOpenItem(null);
                      await loadData();
                    }}
                    className="inline-flex min-h-[44px] sm:min-h-[36px] items-center rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    {t('confirmClearAll')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="inline-flex min-h-[44px] sm:min-h-[36px] items-center rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold"
                  >
                    {t('cancel')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('clearAll')}</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
            <p className="text-slate-500 dark:text-[#A8B7CA]">{t('totalSavedItems')}</p>
            <p className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {storage.itemCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
            <p className="text-slate-500 dark:text-[#A8B7CA]">{t('storageUsedLabel')}</p>
            <p className="mt-1 font-mono text-xl font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">
              {formatBytes(storage.usedBytes)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
            <p className="text-slate-500 dark:text-[#A8B7CA]">{t('pendingSyncLabel')}</p>
            <p className="mt-1 font-mono text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {pendingSyncCount}
            </p>
          </div>
        </div>

        {quotaPct !== null && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#A8B7CA] tabular-nums">
              <span>{t('browserStorageQuota')}</span>
              <span>
                {formatBytes(storage.browserUsageBytes ?? storage.usedBytes)} /{' '}
                {formatBytes(storage.browserQuotaBytes ?? 0)}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#0D1B2D]">
              <div
                className="h-full rounded-full bg-[#28C7F7]"
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Pending Sync Queue */}
      {queueItems.length > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-amber-900 dark:text-amber-200">
                {t('pendingSyncQueueTitle')} ({queueItems.length})
              </h3>
              <p className="text-xs text-amber-800/90 dark:text-amber-200/80">
                {isOnline
                  ? authSession
                    ? t('syncQueueReadyOnline')
                    : t('syncQueueSignInHint')
                  : t('syncQueueWaitingOffline')}
              </p>
            </div>
            {isOnline && authSession && (
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => void flushOfflineSyncQueue().then(() => loadData())}
                className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg bg-[#28C7F7] px-3.5 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                <span>{t('syncNow')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="grid grid-cols-2 sm:inline-flex gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-[#0D1B2D]">
        {(
          [
            { id: 'all', label: `${t('allLabel')} (${items.length})` },
            { id: 'paper', label: `${t('pastPapers')} (${items.filter((i) => i.kind === 'paper').length})` },
            { id: 'note', label: `${t('notes')} (${items.filter((i) => i.kind === 'note').length})` },
            { id: 'chapter', label: `${t('chaptersLabel')} (${items.filter((i) => i.kind === 'chapter').length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterKind(tab.id)}
            className={`min-h-[44px] sm:min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              filterKind === tab.id
                ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                : 'text-slate-600 dark:text-[#A8B7CA]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Saved Items List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-[#1E3554] dark:bg-[#12243A] space-y-2">
          <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {t('noSavedOfflineItems')}
          </p>
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA] max-w-md mx-auto">
            {t('noSavedOfflineItemsHint')}
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-[#A8B7CA]">
                    <KindIcon kind={item.kind} />
                    <span>{kindLabel(item.kind)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums font-mono">{formatBytes(item.sizeBytes)}</span>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                    {new Date(item.savedAt).toLocaleDateString()}
                  </span>
                </div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {item.title}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                  Class {item.classLevel} · {item.subject.toUpperCase()} · {item.board}
                </p>
                {item.summary && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{item.summary}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#1E3554]">
                <button
                  type="button"
                  onClick={() => setOpenItem(item)}
                  className="inline-flex min-h-[44px] sm:min-h-[36px] flex-1 items-center justify-center rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                >
                  {t('openOfflineItem')}
                </button>
                {item.route && (
                  <button
                    type="button"
                    onClick={() => navigate(item.route!)}
                    className="inline-flex min-h-[44px] sm:min-h-[36px] items-center justify-center rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold"
                  >
                    {t('viewInLibrary')}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={t('removeOffline')}
                  onClick={async () => {
                    await removeOfflineItem(item.id);
                    if (openItem?.id === item.id) setOpenItem(null);
                    await loadData();
                  }}
                  className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] items-center justify-center rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Offline Reader Modal */}
      {openItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setOpenItem(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#12243A] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-[#1E3554] px-4 sm:px-5 py-3.5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-sky-700 dark:text-[#28C7F7]">
                  {kindLabel(openItem.kind)} · Class {openItem.classLevel} · {openItem.subject.toUpperCase()} · {openItem.board}
                </p>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white truncate">
                  {openItem.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label={t('close')}
                onClick={() => setOpenItem(null)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#0D1B2D] shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
              {openItem.blob && openBlobUrl && (openItem.mimeType || '').includes('pdf') ? (
                <PdfInlineViewer
                  url={openBlobUrl}
                  title={openItem.title}
                  fileName={openItem.fileName}
                  lowBandwidth={lowBandwidth}
                  heightClass="h-[62vh]"
                />
              ) : null}

              {openItem.summary && (
                <p className="text-xs font-medium text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
                  {openItem.summary}
                </p>
              )}

              {openItem.content ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                  {openItem.content}
                </div>
              ) : !openItem.blob ? (
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                  {t('offlineMetadataOnly')}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
