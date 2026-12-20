import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  ExternalLink,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useEdu } from '../../context/EduContext';
import {
  buildPdfInventoryExport,
  classifyPdfStorageLocation,
  probePdfUrlHealth,
  type PdfHealthResult,
  type PdfStorageKind,
} from '../../utils/firebaseStoragePdf';
import { formatFileSizeMb } from '../../utils/uploadTextbookPdf';

interface StorageRecordRow {
  key: string;
  kind: 'textbook' | 'paper' | 'note';
  id: string;
  title: string;
  classLevel: string;
  subject: string;
  url?: string;
  fileSizeBytes?: number;
  storageKind: PdfStorageKind;
}

export const AdminStorageHealthPanel: React.FC = () => {
  const { t, allTextbooks, allPapers, uploadedNotes } = useEdu();
  const [filter, setFilter] = useState<'all' | PdfStorageKind>('all');
  const [checkingAll, setCheckingAll] = useState(false);
  const [checkingKey, setCheckingKey] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, PdfHealthResult>>({});

  const rows = useMemo<StorageRecordRow[]>(() => {
    const tbRows: StorageRecordRow[] = allTextbooks
      .filter((tb) => Boolean(tb.pdfUrl))
      .map((tb) => ({
        key: `textbook:${tb.id}`,
        kind: 'textbook',
        id: tb.id,
        title: tb.title,
        classLevel: tb.classLevel,
        subject: tb.subject,
        url: tb.pdfUrl,
        fileSizeBytes: tb.fileSizeBytes,
        storageKind: classifyPdfStorageLocation(tb.pdfUrl),
      }));

    const paperRows: StorageRecordRow[] = allPapers
      .filter((p) => Boolean(p.url))
      .map((p) => ({
        key: `paper:${p.id}`,
        kind: 'paper',
        id: p.id,
        title: p.title,
        classLevel: p.classLevel,
        subject: p.subject,
        url: p.url,
        fileSizeBytes: p.fileSizeBytes,
        storageKind: classifyPdfStorageLocation(p.url),
      }));

    const noteRows: StorageRecordRow[] = uploadedNotes
      .filter((n) => Boolean(n.pdfUrl))
      .map((n) => ({
        key: `note:${n.id}`,
        kind: 'note',
        id: n.id,
        title: n.title,
        classLevel: n.classLevel,
        subject: n.subject,
        url: n.pdfUrl,
        fileSizeBytes: n.fileSizeBytes,
        storageKind: classifyPdfStorageLocation(n.pdfUrl),
      }));

    return [...tbRows, ...paperRows, ...noteRows];
  }, [allTextbooks, allPapers, uploadedNotes]);

  const counts = useMemo(() => {
    let cloud = 0;
    let local = 0;
    let external = 0;
    let ok = 0;
    let broken = 0;
    for (const r of rows) {
      if (r.storageKind === 'firebase-storage') cloud += 1;
      else if (r.storageKind === 'local-disk') local += 1;
      else if (r.storageKind === 'external') external += 1;
      const res = results[r.key];
      if (res?.status === 'ok') ok += 1;
      else if (res && res.status !== 'none') broken += 1;
    }
    return { total: rows.length, cloud, local, external, ok, broken };
  }, [rows, results]);

  const filtered = useMemo(
    () => (filter === 'all' ? rows : rows.filter((r) => r.storageKind === filter)),
    [rows, filter]
  );

  const checkOne = async (row: StorageRecordRow) => {
    setCheckingKey(row.key);
    try {
      const res = await probePdfUrlHealth(row.url);
      setResults((prev) => ({ ...prev, [row.key]: res }));
    } finally {
      setCheckingKey(null);
    }
  };

  const checkAll = async () => {
    setCheckingAll(true);
    try {
      const targets = filtered;
      const batchSize = 4;
      for (let i = 0; i < targets.length; i += batchSize) {
        const chunk = targets.slice(i, i + batchSize);
        const settled = await Promise.all(
          chunk.map(async (row) => [row.key, await probePdfUrlHealth(row.url)] as const)
        );
        setResults((prev) => {
          const next = { ...prev };
          for (const [key, res] of settled) next[key] = res;
          return next;
        });
      }
    } finally {
      setCheckingAll(false);
    }
  };

  const handleExportPdfList = () => {
    const payload = buildPdfInventoryExport(
      rows.map((r) => ({
        kind: r.kind,
        id: r.id,
        title: r.title,
        classLevel: r.classLevel,
        subject: r.subject,
        storageKind: r.storageKind,
        url: r.url,
        fileSizeBytes: r.fileSizeBytes,
        healthStatus: results[r.key]?.status,
      }))
    );
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `edubridge-pdf-inventory-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold">{t('storageHealthTitle')}</h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#A8B7CA]">
              {t('storageHealthSubtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleExportPdfList}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold hover:border-[#28C7F7] disabled:opacity-50 dark:border-[#1E3554]"
            >
              <Download className="h-4 w-4" />
              <span>{t('exportPdfList')}</span>
            </button>
            <button
              type="button"
              disabled={checkingAll || filtered.length === 0}
              onClick={() => void checkAll()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
            >
              {checkingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span>{t('checkStorageHealth')}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
          <div className="rounded-xl border border-slate-200 p-3 dark:border-[#1E3554]">
            <p className="text-slate-500">Total PDFs</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums">{counts.total}</p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <p className="text-emerald-700 dark:text-emerald-300">{t('cloudStorageLabel')}</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
              {counts.cloud}
            </p>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
            <p className="text-amber-800 dark:text-amber-300">{t('localDiskLabel')}</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-amber-800 dark:text-amber-300">
              {counts.local}
            </p>
          </div>
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3">
            <p className="text-sky-700 dark:text-sky-300">{t('externalLinkLabel')}</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-sky-700 dark:text-sky-300">
              {counts.external}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3 dark:border-[#1E3554]">
            <p className="text-slate-500">Probed OK / Issues</p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400">{counts.ok}</span>
              {' / '}
              <span className="text-rose-600 dark:text-rose-400">{counts.broken}</span>
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {([
            ['all', `All (${counts.total})`],
            ['firebase-storage', `${t('cloudStorageLabel')} (${counts.cloud})`],
            ['local-disk', `${t('localDiskLabel')} (${counts.local})`],
            ['external', `${t('externalLinkLabel')} (${counts.external})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === id
                  ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-800 dark:text-[#28C7F7]'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-[#1E3554]">
          No PDF records match this storage filter.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#12243A]">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
              <tr>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Storage</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3">Health</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#1E3554]">
              {filtered.map((row) => {
                const probe = results[row.key];
                return (
                  <tr key={row.key} className="hover:bg-slate-50/60 dark:hover:bg-[#0D1B2D]/50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-[#F8FAFC]">{row.title}</p>
                      <p className="text-[11px] text-slate-500">
                        {row.kind.toUpperCase()} · Class {row.classLevel} · {row.subject}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {row.storageKind === 'firebase-storage' ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">
                          <Cloud className="h-3 w-3" />
                          {t('cloudStorageLabel')}
                        </span>
                      ) : row.storageKind === 'local-disk' ? (
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-800 dark:text-amber-300">
                            <HardDrive className="h-3 w-3" />
                            {t('localDiskLabel')}
                          </span>
                          <p className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                            {t('reuploadPermanent')}
                          </p>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-semibold text-sky-700 dark:text-sky-300">
                          <ExternalLink className="h-3 w-3" />
                          {t('externalLinkLabel')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-[#A8B7CA]">
                      {row.fileSizeBytes ? formatFileSizeMb(row.fileSizeBytes) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {!probe ? (
                        <span className="text-slate-400">Not checked</span>
                      ) : probe.status === 'ok' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>
                            {probe.message} ({probe.latencyMs}ms)
                          </span>
                        </span>
                      ) : probe.status === 'missing' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                          <XCircle className="h-3.5 w-3.5" />
                          <span>{probe.message}</span>
                        </span>
                      ) : probe.status === 'forbidden' ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>{probe.message}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{probe.message}</span>
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={checkingKey === row.key || checkingAll}
                        onClick={() => void checkOne(row)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 px-3 py-1 font-semibold hover:border-[#28C7F7] disabled:opacity-50 dark:border-[#1E3554]"
                      >
                        {checkingKey === row.key ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3 w-3" />
                        )}
                        <span>Check</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
