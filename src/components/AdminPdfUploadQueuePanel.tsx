import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  FolderOpen,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { AttachExternalPdfCard } from './admin/AttachExternalPdfCard';
import { PdfInlineViewer } from './PdfInlineViewer';
import { useEdu } from '../context/EduContext';
import { useUploads } from '../context/UploadContext';
import type {
  BoardName,
  ClassLevel,
  MediumLanguage,
  PdfDocumentType,
  PdfUploadJob,
  PdfUploadStatus,
  SubjectId,
} from '../types/edu';
import { formatFileSizeMb, isValidPdfSelection } from '../utils/uploadTextbookPdf';

interface StagedPdfSelection {
  key: string;
  file: File;
  error?: string;
}

const ALL_STATUSES: PdfUploadStatus[] = ['Pending', 'Uploading', 'Uploaded', 'Processing', 'Completed', 'Failed'];

function badgeClassForStatus(status: PdfUploadStatus): string {
  switch (status) {
    case 'Completed':
      return 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 'Failed':
      return 'border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300';
    case 'Processing':
    case 'Uploaded':
      return 'border-amber-500/30 bg-amber-500/15 text-amber-800 dark:text-amber-300';
    default:
      return 'border-[#28C7F7]/30 bg-sky-500/15 text-sky-700 dark:text-[#28C7F7]';
  }
}

function docTypeLabel(t?: PdfDocumentType | 'auto'): string {
  if (t === 'past-paper') return 'Past Paper';
  if (t === 'notes') return 'Study Notes';
  if (t === 'textbook') return 'Textbook';
  return 'Auto-Detect';
}

function formatTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminPdfUploadQueuePanel: React.FC<{
  onFlash?: (msg: string) => void;
  onError?: (msg: string) => void;
}> = ({ onFlash, onError }) => {
  const { allSubjects, isOnline, t } = useEdu();
  const {
    serverJobs,
    jobStats,
    loadingServerJobs,
    refreshServerJobs,
    startUnifiedPdfUploads,
    retryServerPdfJob,
    deleteServerPdfJob,
  } = useUploads();

  const [searchParams] = useSearchParams();
  const [stagedFiles, setStagedFiles] = useState<StagedPdfSelection[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reqType, setReqType] = useState<PdfDocumentType | 'auto'>(() => {
    const param = searchParams.get('type');
    return param === 'textbook' || param === 'notes' || param === 'past-paper' ? param : 'auto';
  });
  const [reqClass, setReqClass] = useState<ClassLevel | 'auto'>('auto');
  const [reqSubject, setReqSubject] = useState<SubjectId | 'auto'>('auto');
  const [reqYearRaw, setReqYearRaw] = useState('');
  const [reqBoard, setReqBoard] = useState<BoardName | ''>('');
  const [reqLanguage, setReqLanguage] = useState<MediumLanguage | ''>('');
  const [reqChapter, setReqChapter] = useState('');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [uploadNotice, setUploadNotice] = useState('');
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    const param = searchParams.get('type');
    if (param === 'textbook' || param === 'notes' || param === 'past-paper') {
      setReqType(param);
    }
  }, [searchParams]);

  // Queue Filters
  const [filterQuery, setFilterQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | PdfDocumentType>('all');
  const [filterClass, setFilterClass] = useState<'all' | ClassLevel>('all');
  const [filterSubject, setFilterSubject] = useState<'all' | SubjectId>('all');
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | PdfUploadStatus>('all');

  // Row action states
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);
  const [needsFileJobId, setNeedsFileJobId] = useState<string | null>(null);
  const [confirmDeleteJobId, setConfirmDeleteJobId] = useState<string | null>(null);
  const [deletingJobId, setDeletingJobId] = useState<string | null>(null);
  const [previewJob, setPreviewJob] = useState<PdfUploadJob | null>(null);

  useEffect(() => {
    void refreshServerJobs({
      type: filterType,
      classLevel: filterClass,
      subject: filterSubject,
      year: filterYear,
      status: filterStatus,
      q: filterQuery,
    });
  }, [filterType, filterClass, filterSubject, filterYear, filterStatus, filterQuery, refreshServerJobs]);

  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    for (let y = 2026; y >= 2010; y--) years.add(y);
    for (const j of serverJobs) {
      const jy = j.detectedYear || j.requestedYear;
      if (jy) years.add(jy);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [serverJobs]);

  function addSelectedFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    setUploadError('');
    setUploadNotice('');
    setStagedFiles((prev) => {
      const existingKeys = new Set(prev.map((x) => x.key));
      const next = [...prev];
      for (const file of incoming) {
        const key = `${file.name}::${file.size}::${file.lastModified}`;
        if (existingKeys.has(key)) continue;
        const validationErr = isValidPdfSelection(file);
        next.push({ key, file, error: validationErr || undefined });
      }
      return next.slice(0, 25);
    });
  }

  async function handleStartUploads(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || stagedFiles.length === 0) return;
    setUploadError('');
    setUploadNotice('');

    const validItems = stagedFiles.filter((item) => !item.error);
    if (validItems.length === 0) {
      setUploadError('Please remove invalid files before starting upload.');
      return;
    }

    const parsedYear = reqYearRaw.trim() ? Number(reqYearRaw.trim()) : null;
    if (reqYearRaw.trim() && (!Number.isFinite(parsedYear) || (parsedYear ?? 0) < 2010 || (parsedYear ?? 0) > 2030)) {
      setUploadError('Academic year must be between 2010 and 2030, or left blank for Auto-Detect.');
      return;
    }

    setSubmitting(true);
    const result = await startUnifiedPdfUploads(
      validItems.map((item, idx) => ({
        file: item.file,
        requestedType: reqType,
        requestedClass: reqClass,
        requestedSubject: reqSubject,
        requestedYear: parsedYear,
        requestedTitle: validItems.length === 1 && idx === 0 && reqTitle.trim() ? reqTitle.trim() : undefined,
        requestedBoard: reqBoard || undefined,
        requestedLanguage: reqLanguage || undefined,
        requestedChapter: reqChapter.trim() || undefined,
        requestedDescription: reqDesc.trim() || undefined,
      }))
    );
    setSubmitting(false);

    // Keep any failed files selected in staging with their error message; clear only succeeded ones!
    const failedByName = new Map(result.errors.map((er) => [er.fileName, er.message]));
    setStagedFiles((prev) =>
      prev
        .filter((item) => Boolean(item.error) || failedByName.has(item.file.name))
        .map((item) =>
          failedByName.has(item.file.name) ? { ...item, error: failedByName.get(item.file.name) } : item
        )
    );

    if (result.startedIds.length > 0) {
      if (validItems.length === 1 && failedByName.size === 0) {
        setReqTitle('');
      }
      const msg = `Queued ${result.startedIds.length} PDF upload${result.startedIds.length === 1 ? '' : 's'} with 2 MB resumable chunks.`;
      setUploadNotice(msg);
      onFlash?.(msg);
    }
    if (result.errors.length > 0) {
      const errSummary = result.errors.map((x) => `${x.fileName}: ${x.message}`).join(' · ');
      setUploadError(errSummary);
      onError?.(errSummary);
    }
  }

  async function handleRetry(job: PdfUploadJob, overrideFile?: File) {
    setRetryingJobId(job.id);
    setNeedsFileJobId(null);
    const res = await retryServerPdfJob(job.id, overrideFile);
    setRetryingJobId(null);
    if (!res.ok) {
      if (res.requiresFile) {
        setNeedsFileJobId(job.id);
      }
      onError?.(res.error || 'Retry failed.');
    } else {
      onFlash?.(`Resumed / re-queued "${job.fileName}".`);
    }
  }

  async function handleConfirmDelete(job: PdfUploadJob) {
    setDeletingJobId(job.id);
    try {
      await deleteServerPdfJob(job.id);
      setConfirmDeleteJobId(null);
      onFlash?.(`Deleted "${job.fileName}" and cleaned up stored records.`);
    } catch (err: unknown) {
      onError?.(err instanceof Error ? err.message : 'Failed to delete document.');
    } finally {
      setDeletingJobId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* 4 KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">Total PDFs</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {jobStats.total}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">Completed</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-500 tabular-nums">{jobStats.completed}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">Currently Processing</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#28C7F7] tabular-nums">{jobStats.processing}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">Failed</p>
          <p className="mt-1 font-mono text-2xl font-bold text-rose-500 tabular-nums">{jobStats.failed}</p>
        </div>
      </div>

      <AttachExternalPdfCard onFlash={onFlash} onError={onError} />

      {/* Persistent Resumable Upload Form */}
      <form
        onSubmit={handleStartUploads}
        className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Server className="h-4 w-4 text-[#28C7F7]" />
              <span>Persistent PDF Upload &amp; Background Processing Queue</span>
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A8B7CA]">
              Upload Sindh Board textbooks, notes, or past papers (single or multiple PDFs up to 500 MB each). Leave metadata on Auto-Detect or set explicit overrides below.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-bold text-sky-700 dark:text-[#28C7F7] hover:bg-sky-500/20">
            <FileUp className="h-4 w-4" />
            <span>Select PDF(s)</span>
            <input
              type="file"
              multiple
              accept="application/pdf,.pdf"
              disabled={submitting}
              onChange={(e) => {
                if (e.target.files) addSelectedFiles(e.target.files);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>

        {/* Honest Mobile & Browser Suspend Explanation */}
        <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 px-3.5 py-2.5 text-[11px] text-sky-900 dark:text-sky-200 leading-relaxed space-y-1">
          <p>
            <strong>Mobile &amp; Slow Network Reliability:</strong> Files stream in resilient <strong>2 MB chunks</strong>. If your connection drops or your phone pauses the browser mid-upload, uploaded chunks stay saved on the server and resume automatically when you return. Once the status reaches <strong>Uploaded</strong>, PDF text extraction, Sindh Board classification, and library publishing run completely on the server—even if you lock your phone or close the tab.
          </p>
          <p>
            <strong>Cloud Persistence (Firebase Storage):</strong> Completed PDFs are uploaded to Firebase Storage for a persistent HTTPS URL (with automatic fallback to the server copy if Firebase Storage or <code>storage.rules</code> is not yet enabled in the Firebase Console).
          </p>
        </div>

        {!isOnline && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
            {t('offlineUploadsNotice')}
          </div>
        )}

        {/* Drag & Drop Target */}
        <label
          onDragOver={(ev) => {
            ev.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(ev) => {
            ev.preventDefault();
            setDragActive(false);
            if (ev.dataTransfer.files) addSelectedFiles(ev.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
            dragActive
              ? 'border-[#28C7F7] bg-[#28C7F7]/10'
              : 'border-slate-300 bg-slate-50 hover:border-[#28C7F7] dark:border-[#1E3554] dark:bg-[#0D1B2D]'
          }`}
        >
          <Upload className="h-6 w-6 text-[#28C7F7]" />
          <span className="text-xs font-bold text-slate-900 dark:text-white">
            Drag &amp; drop one or more PDF files here, or tap to browse
          </span>
          <span className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
            Validates %PDF- header, deduplicates identical PDFs (SHA-256), and preserves failed selections for retry
          </span>
          <input
            type="file"
            multiple
            accept="application/pdf,.pdf"
            disabled={submitting}
            onChange={(e) => {
              if (e.target.files) addSelectedFiles(e.target.files);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </label>

        {/* Staged Files List (Preserved on Failure) */}
        {stagedFiles.length > 0 && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 dark:text-white tabular-nums">
                Selected PDFs ({stagedFiles.length})
              </span>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStagedFiles([])}
                className="text-[11px] font-semibold text-slate-500 hover:text-rose-500"
              >
                Clear All
              </button>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-[#1E3554]">
              {stagedFiles.map((item) => (
                <div key={item.key} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">{item.file.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                      {formatFileSizeMb(item.file.size)}
                    </p>
                    {item.error && (
                      <p className="mt-0.5 text-[11px] font-medium text-rose-500">{item.error}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setStagedFiles((prev) => prev.filter((x) => x.key !== item.key))}
                    aria-label={`Remove ${item.file.name}`}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-rose-500 dark:hover:bg-[#12243A]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Metadata Overrides */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#A8B7CA] mb-1">
              Document Type
            </label>
            <select
              value={reqType}
              onChange={(e) => setReqType(e.target.value as PdfDocumentType | 'auto')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="auto">Auto-Detect from PDF</option>
              <option value="textbook">Textbook</option>
              <option value="notes">Study Notes</option>
              <option value="past-paper">Past Paper</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#A8B7CA] mb-1">
              Class
            </label>
            <select
              value={reqClass}
              onChange={(e) => setReqClass(e.target.value as ClassLevel | 'auto')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="auto">Auto-Detect</option>
              <option value="9">Class 9</option>
              <option value="10">Class 10</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#A8B7CA] mb-1">
              Subject
            </label>
            <select
              value={reqSubject}
              onChange={(e) => setReqSubject(e.target.value as SubjectId | 'auto')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="auto">Auto-Detect</option>
              {allSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#A8B7CA] mb-1">
              Academic Year
            </label>
            <input
              type="number"
              min={2010}
              max={2030}
              placeholder="Auto-Detect"
              value={reqYearRaw}
              onChange={(e) => setReqYearRaw(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#A8B7CA] mb-1">
              Board / Source
            </label>
            <select
              value={reqBoard}
              onChange={(e) => setReqBoard(e.target.value as BoardName | '')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="">Auto-Select Board</option>
              <option value="Sindh Textbook Board">Sindh Textbook Board</option>
              <option value="BISE Hyderabad">BISE Hyderabad</option>
              <option value="BSEK Karachi">BSEK Karachi</option>
              <option value="Independent Archive">Independent Archive</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#A8B7CA] mb-1">
              Language
            </label>
            <select
              value={reqLanguage}
              onChange={(e) => setReqLanguage(e.target.value as MediumLanguage | '')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="">Auto-Detect</option>
              <option value="English">English</option>
              <option value="Urdu">Urdu</option>
              <option value="Sindhi">Sindhi</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {stagedFiles.length <= 1 && (
            <input
              type="text"
              placeholder="Custom Title (optional; defaults to cleaned filename)"
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          )}
          <input
            type="text"
            placeholder="Chapter Name (helpful for Notes PDFs, optional)"
            value={reqChapter}
            onChange={(e) => setReqChapter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          />
          <input
            type="text"
            placeholder="Short Description (optional)"
            value={reqDesc}
            onChange={(e) => setReqDesc(e.target.value)}
            className={`rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] ${
              stagedFiles.length > 1 ? 'sm:col-span-2' : ''
            }`}
          />
        </div>

        {uploadError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{uploadError}</span>
          </div>
        )}
        {uploadNotice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{uploadNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="submit"
            disabled={submitting || stagedFiles.filter((x) => !x.error).length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-[#28C7F7] px-5 py-2.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            <span>
              {submitting
                ? 'Starting Queue...'
                : `Start Persistent Upload${stagedFiles.length > 1 ? ` (${stagedFiles.filter((x) => !x.error).length})` : ''}`}
            </span>
          </button>
        </div>
      </form>

      {/* Queue Filters & Job List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#28C7F7]" />
              <span>PDF Processing Queue ({serverJobs.length})</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              Live chunk transfer, automatic classification, retry handling, and document removal.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingServerJobs}
            onClick={() => void refreshServerJobs()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#0D1B2D] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingServerJobs ? 'animate-spin' : ''}`} />
            <span>Refresh Queue</span>
          </button>
        </div>

        {/* Search & Filters */}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Search filename, title, or extracted text..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-8 pe-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>

          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as 'all' | PdfDocumentType)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          >
            <option value="all">All Types</option>
            <option value="textbook">Textbooks</option>
            <option value="notes">Notes</option>
            <option value="past-paper">Past Papers</option>
          </select>

          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value as 'all' | ClassLevel)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          >
            <option value="all">All Classes</option>
            <option value="9">Class 9</option>
            <option value="10">Class 10</option>
          </select>

          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value as 'all' | SubjectId)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          >
            <option value="all">All Subjects</option>
            {allSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="all">Year: All</option>
              {yearOptions.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | PdfUploadStatus)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="all">Status: All</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Job Cards */}
        {serverJobs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#A8B7CA]">
            {loadingServerJobs ? 'Loading PDF processing queue...' : 'No PDF upload jobs match your current filters.'}
          </div>
        ) : (
          <div className="space-y-3">
            {serverJobs.map((job) => {
              const effectiveType = job.detectedType || job.requestedType;
              const effectiveClass = job.detectedClass || (job.requestedClass !== 'auto' ? job.requestedClass : undefined);
              const effectiveSubject =
                job.detectedSubject || (job.requestedSubject && job.requestedSubject !== 'auto' ? job.requestedSubject : undefined);
              const effectiveYear = job.detectedYear || job.requestedYear || undefined;
              const pct =
                job.status === 'Completed' || job.status === 'Uploaded' || job.status === 'Processing'
                  ? 100
                  : Math.min(99, Math.round((job.uploadedBytes / Math.max(1, job.fileSizeBytes)) * 100));

              return (
                <div
                  key={job.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${badgeClassForStatus(
                            job.status
                          )}`}
                        >
                          {(job.status === 'Uploading' || job.status === 'Processing') && (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          )}
                          <span>{job.status}</span>
                        </span>
                        <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                          {job.requestedTitle || job.fileName}
                        </h4>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate">
                        File: {job.fileName} · Size: {formatFileSizeMb(job.fileSizeBytes)}
                        {typeof job.pageCount === 'number' ? ` · ${job.pageCount} pages` : ''}
                        {job.retryCount > 0 ? ` · Retries: ${job.retryCount}` : ''}
                      </p>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                        <span className="rounded bg-white px-2 py-0.5 font-semibold text-slate-700 border border-slate-200 dark:bg-[#12243A] dark:border-[#1E3554] dark:text-[#28C7F7]">
                          {docTypeLabel(effectiveType)}
                        </span>
                        {effectiveClass && (
                          <span className="rounded bg-white px-2 py-0.5 font-semibold text-slate-700 border border-slate-200 dark:bg-[#12243A] dark:border-[#1E3554] dark:text-slate-200">
                            Class {effectiveClass}
                          </span>
                        )}
                        {effectiveSubject && (
                          <span className="rounded bg-white px-2 py-0.5 font-semibold text-slate-700 border border-slate-200 dark:bg-[#12243A] dark:border-[#1E3554] dark:text-slate-200">
                            {effectiveSubject.toUpperCase()}
                          </span>
                        )}
                        {effectiveYear && (
                          <span className="rounded bg-white px-2 py-0.5 font-mono font-semibold text-slate-700 border border-slate-200 dark:bg-[#12243A] dark:border-[#1E3554] dark:text-slate-200">
                            {effectiveYear}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-[#A8B7CA] ms-1">
                          <Clock className="h-3 w-3" />
                          <span>Created {formatTimestamp(job.createdAt)}</span>
                          {job.completedAt ? ` · Done ${formatTimestamp(job.completedAt)}` : ''}
                        </span>
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {job.pdfUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewJob(job)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-2.5 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View PDF</span>
                          </button>
                          {job.status === 'Completed' && job.publishedDocId && (
                            <Link
                              to={
                                effectiveType === 'past-paper'
                                  ? `/app/papers?paper=${encodeURIComponent(job.publishedDocId)}`
                                  : effectiveType === 'notes'
                                  ? `/app/notes?note=${encodeURIComponent(job.publishedDocId)}`
                                  : `/app/textbooks?book=${encodeURIComponent(job.publishedDocId)}`
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Open in Library</span>
                            </Link>
                          )}
                        </>
                      )}

                      {job.status !== 'Completed' && (
                        <button
                          type="button"
                          disabled={retryingJobId === job.id}
                          onClick={() => void handleRetry(job)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-2.5 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>{retryingJobId === job.id ? 'Retrying...' : 'Retry Job'}</span>
                        </button>
                      )}

                      {confirmDeleteJobId === job.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingJobId === job.id}
                            onClick={() => void handleConfirmDelete(job)}
                            className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            {deletingJobId === job.id ? 'Deleting...' : 'Confirm Delete'}
                          </button>
                          <button
                            type="button"
                            disabled={deletingJobId === job.id}
                            onClick={() => setConfirmDeleteJobId(null)}
                            className="rounded-lg border border-slate-300 dark:border-[#1E3554] px-2.5 py-1.5 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteJobId(job.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Document</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Progress Bar */}
                  {(job.status === 'Pending' || job.status === 'Uploading' || job.status === 'Uploaded' || job.status === 'Processing') && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                        <span>
                          {job.status === 'Uploaded' || job.status === 'Processing'
                            ? 'Uploaded to server · extracting text & classifying...'
                            : `${formatFileSizeMb(job.uploadedBytes)} / ${formatFileSizeMb(job.fileSizeBytes)} (${job.receivedChunks.length}/${job.totalChunks} chunks)`}
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#12243A]">
                        <div className="h-full bg-[#28C7F7] transition-all duration-150" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}

                  {/* Re-pick File Prompt if Chunk Resume Needed & IndexedDB Cleared */}
                  {needsFileJobId === job.id && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                      <span>
                        {job.receivedChunks.length}/{job.totalChunks} chunks are saved on the server. Re-select the same PDF file to finish remaining chunks:
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#28C7F7] px-3 py-1 text-xs font-bold text-[#07111F]">
                        <FolderOpen className="h-3.5 w-3.5" />
                        <span>Pick PDF to Resume</span>
                        <input
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleRetry(job, f);
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  )}

                  {/* Extracted Text Snippet Preview */}
                  {job.extractedSnippet && (
                    <p className="rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-[11px] text-slate-600 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-[#A8B7CA] line-clamp-2">
                      <strong className="text-slate-800 dark:text-slate-200">Extracted Text:</strong> {job.extractedSnippet}
                    </p>
                  )}

                  {/* Error Message */}
                  {job.errorMessage && (
                    <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>
                        {job.errorMessage}
                        {job.storedFileName ? ' (Original PDF remains safely stored on server.)' : ''}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {previewJob && previewJob.pdfUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-5xl rounded-2xl border border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#12243A] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-[#1E3554] px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                  {previewJob.requestedTitle || previewJob.fileName}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate">
                  {previewJob.fileName} · {formatFileSizeMb(previewJob.fileSizeBytes)}
                  {typeof previewJob.pageCount === 'number' ? ` · ${previewJob.pageCount} pages` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewJob(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#0D1B2D]"
                aria-label="Close PDF preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4">
              <PdfInlineViewer
                url={previewJob.pdfUrl}
                title={previewJob.requestedTitle || previewJob.fileName}
                fileName={previewJob.fileName}
                heightClass="h-[72vh]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
