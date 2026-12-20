import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { doc, getDocFromServer } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Database,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useEdu } from '../../context/EduContext';
import { db } from '../../lib/firebase';
import {
  classifyPdfStorageLocation,
  getFirebaseStorageAvailability,
} from '../../utils/firebaseStoragePdf';

type StatusTone = 'ok' | 'warning' | 'unavailable';

interface ServerSystemStatus {
  adminAccessMethod?: 'custom-claim' | 'email-allowlist' | 'passcode' | 'none';
  allowlistConfigured?: boolean;
  passcodeConfigured?: boolean;
  firebaseConfigured?: boolean;
  pdfCounts?: {
    total: number;
    cloud: number;
    localDisk: number;
    external: number;
  };
}

function StatusBadge({ tone, label }: { tone: StatusTone; label: string }) {
  const cls =
    tone === 'ok'
      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
      : tone === 'warning'
      ? 'border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-300'
      : 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300';
  const Icon = tone === 'ok' ? CheckCircle2 : tone === 'warning' ? AlertTriangle : CloudOff;

  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${cls}`}>
      <Icon className="h-3 w-3 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export const AdminSystemStatusCard: React.FC = () => {
  const { t, authSession, allTextbooks, allPapers, uploadedNotes } = useEdu();
  const [checking, setChecking] = useState(false);
  const [firestoreTone, setFirestoreTone] = useState<StatusTone>('warning');
  const [firestoreDetail, setFirestoreDetail] = useState('Not checked yet');
  const [serverStatus, setServerStatus] = useState<ServerSystemStatus | null>(null);

  const clientPdfCounts = useMemo(() => {
    let cloud = 0;
    let localDisk = 0;
    let external = 0;
    const urls = [
      ...allTextbooks.map((x) => x.pdfUrl),
      ...allPapers.map((x) => x.url),
      ...uploadedNotes.map((x) => x.pdfUrl),
    ].filter((u): u is string => Boolean(u && u.trim()));

    for (const u of urls) {
      const kind = classifyPdfStorageLocation(u);
      if (kind === 'firebase-storage') cloud += 1;
      else if (kind === 'local-disk') localDisk += 1;
      else if (kind === 'external') external += 1;
    }
    return { total: urls.length, cloud, localDisk, external };
  }, [allTextbooks, allPapers, uploadedNotes]);

  const storageAvail = getFirebaseStorageAvailability();
  const storageTone: StatusTone =
    storageAvail.checked && !storageAvail.available
      ? 'unavailable'
      : storageAvail.checked && storageAvail.available
      ? 'ok'
      : 'warning';
  const storageBadgeLabel =
    storageTone === 'ok'
      ? t('statusOk')
      : storageTone === 'unavailable'
      ? t('statusNotAvailable')
      : t('statusWarning');
  const storageDetail =
    storageTone === 'ok'
      ? 'Ready for persistent PDF uploads'
      : storageTone === 'unavailable'
      ? storageAvail.lastErrorMessage || 'Cloud storage is not enabled. Uploads fall back to server disk.'
      : 'Not verified yet (Starter-tier projects do not enable Storage by default)';

  const runChecks = useCallback(async () => {
    setChecking(true);
    try {
      const [fsResult, srvResult] = await Promise.all([
        getDocFromServer(doc(db, 'test', 'connection'))
          .then(() => ({ tone: 'ok' as StatusTone, detail: 'Connected to Firestore' }))
          .catch((err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Unable to reach Firestore';
            const offline = /offline|network/i.test(msg);
            return {
              tone: offline ? ('warning' as StatusTone) : ('unavailable' as StatusTone),
              detail: msg.slice(0, 120),
            };
          }),
        fetch('/api/admin/system-status', {
          headers: authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {},
        })
          .then((r) => (r.ok ? (r.json() as Promise<ServerSystemStatus>) : null))
          .catch(() => null),
      ]);
      setFirestoreTone(fsResult.tone);
      setFirestoreDetail(fsResult.detail);
      if (srvResult) setServerStatus(srvResult);
    } finally {
      setChecking(false);
    }
  }, [authSession?.token]);

  useEffect(() => {
    void runChecks();
  }, [runChecks]);

  const effectiveMethod =
    authSession?.adminMethod && authSession.adminMethod !== 'none'
      ? authSession.adminMethod
      : serverStatus?.adminAccessMethod || 'none';

  const adminMethodLabel =
    effectiveMethod === 'custom-claim'
      ? t('adminMethodCustomClaim')
      : effectiveMethod === 'email-allowlist'
      ? t('adminMethodAllowlist')
      : effectiveMethod === 'passcode'
      ? t('adminMethodPasscode')
      : t('statusNotAvailable');

  const adminTone: StatusTone =
    effectiveMethod === 'custom-claim' || effectiveMethod === 'email-allowlist'
      ? 'ok'
      : effectiveMethod === 'passcode'
      ? 'warning'
      : 'unavailable';

  const counts = clientPdfCounts;
  const pdfTone: StatusTone = counts.localDisk > 0 ? 'warning' : 'ok';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#28C7F7]" />
            <span>{t('systemStatusTitle')}</span>
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B7CA]">
            {t('systemStatusSubtitle')}
          </p>
        </div>
        <button
          type="button"
          disabled={checking}
          onClick={() => void runChecks()}
          className="inline-flex min-h-[44px] sm:min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:border-[#28C7F7] disabled:opacity-50 dark:border-[#1E3554]"
        >
          {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          <span>{t('recheckStatus')}</span>
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="rounded-xl border border-slate-200 p-3.5 dark:border-[#1E3554] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700 dark:text-[#A8B7CA]">
              {t('adminAccessMethodLabel')}
            </span>
            <StatusBadge
              tone={adminTone}
              label={
                adminTone === 'ok'
                  ? t('statusOk')
                  : adminTone === 'warning'
                  ? t('statusWarning')
                  : t('statusNotAvailable')
              }
            />
          </div>
          <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {adminMethodLabel}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
            {serverStatus?.allowlistConfigured
              ? 'ADMIN_EMAILS is configured on the server.'
              : 'ADMIN_EMAILS not set on server (passcode or custom claim only).'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 p-3.5 dark:border-[#1E3554] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700 dark:text-[#A8B7CA]">
              {t('firebaseStorageLabel')}
            </span>
            <StatusBadge tone={storageTone} label={storageBadgeLabel} />
          </div>
          <p className="text-[11px] text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
            {storageDetail}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 p-3.5 dark:border-[#1E3554] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700 dark:text-[#A8B7CA] inline-flex items-center gap-1">
              <Database className="h-3.5 w-3.5" />
              <span>{t('firestoreConnectionLabel')}</span>
            </span>
            <StatusBadge
              tone={firestoreTone}
              label={
                firestoreTone === 'ok'
                  ? t('statusOk')
                  : firestoreTone === 'warning'
                  ? t('statusWarning')
                  : t('statusNotAvailable')
              }
            />
          </div>
          <p className="text-[11px] text-slate-600 dark:text-[#A8B7CA] leading-relaxed break-words">
            {firestoreDetail}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 p-3.5 dark:border-[#1E3554] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-700 dark:text-[#A8B7CA] inline-flex items-center gap-1">
              <HardDrive className="h-3.5 w-3.5" />
              <span>{t('pdfStorageBreakdownLabel')}</span>
            </span>
            <StatusBadge
              tone={pdfTone}
              label={pdfTone === 'ok' ? t('statusOk') : t('statusWarning')}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-center font-mono tabular-nums pt-0.5">
            <div className="rounded-lg bg-amber-500/10 py-1.5">
              <p className="text-sm font-bold text-amber-800 dark:text-amber-300">{counts.localDisk}</p>
              <p className="text-[10px] text-amber-700 dark:text-amber-300">{t('localDiskLabel')}</p>
            </div>
            <div className="rounded-lg bg-emerald-500/10 py-1.5">
              <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">{counts.cloud}</p>
              <p className="text-[10px] text-emerald-700 dark:text-emerald-300">{t('cloudStorageLabel')}</p>
            </div>
            <div className="rounded-lg bg-sky-500/10 py-1.5">
              <p className="text-sm font-bold text-sky-700 dark:text-sky-300">{counts.external}</p>
              <p className="text-[10px] text-sky-700 dark:text-sky-300">{t('externalLinkLabel')}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
