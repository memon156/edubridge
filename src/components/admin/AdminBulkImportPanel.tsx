import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  WifiOff,
} from 'lucide-react';
import { useEdu } from '../../context/EduContext';
import { computeBankCoverageAudit } from '../../data/examBlueprints';
import { adminUpsertCuratedDoc } from '../../lib/firestoreStore';
import {
  buildBlankTemplate,
  parseBulkImportText,
  type BulkImportFormat,
  type BulkImportKind,
  type BulkImportParseResult,
} from '../../utils/bulkImportValidator';

interface AdminBulkImportPanelProps {
  onFlash?: (msg: string) => void;
  onError?: (msg: string) => void;
}

const IMPORT_KIND_LABELS: Record<BulkImportKind, string> = {
  chapters: 'Chapters',
  mcqs: 'MCQs',
  questions: 'Short / Long Questions',
  languagePrompts: 'Language Prompts',
};

function triggerTemplateDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AdminBulkImportPanel: React.FC<AdminBulkImportPanelProps> = ({ onFlash, onError }) => {
  const {
    t,
    isOnline,
    allSubjects,
    allChapters,
    allMcqs,
    allSolvedQa,
    allPapers,
    refreshDynamicContent,
  } = useEdu();

  const [kind, setKind] = useState<BulkImportKind>('mcqs');
  const [format, setFormat] = useState<BulkImportFormat>('json');
  const [rawText, setRawText] = useState('');
  const [parseResult, setParseResult] = useState<BulkImportParseResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveSummary, setSaveSummary] = useState<{ saved: number; failed: number } | null>(null);

  const coverageRows = useMemo(
    () => computeBankCoverageAudit(allSubjects, allChapters, allMcqs, allSolvedQa, allPapers),
    [allSubjects, allChapters, allMcqs, allSolvedQa, allPapers]
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const detectedFormat: BulkImportFormat = file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json';
    setFormat(detectedFormat);
    const text = await file.text();
    setRawText(text);
    setSaveSummary(null);
    setParseResult(parseBulkImportText(kind, text, detectedFormat));
  };

  const handleValidate = () => {
    setSaveSummary(null);
    setParseResult(parseBulkImportText(kind, rawText, format));
  };

  const handleDownloadTemplate = (fmt: BulkImportFormat) => {
    const content = buildBlankTemplate(kind, fmt);
    const mime = fmt === 'json' ? 'application/json' : 'text/csv';
    triggerTemplateDownload(`edubridge-${kind}-template.${fmt}`, content, mime);
  };

  const handleSaveToFirestore = async () => {
    if (!parseResult || parseResult.validRows.length === 0 || !isOnline) return;
    setSaving(true);
    setSaveSummary(null);
    let saved = 0;
    let failed = 0;
    try {
      for (const row of parseResult.validRows) {
        try {
          await adminUpsertCuratedDoc(row.collectionName, row.id, row.data);
          saved += 1;
        } catch {
          failed += 1;
        }
      }
      setSaveSummary({ saved, failed });
      await refreshDynamicContent();
      if (saved > 0) {
        onFlash?.(`Imported ${saved} ${IMPORT_KIND_LABELS[kind]} row(s) to Firestore${failed ? ` (${failed} failed)` : ''}.`);
      } else {
        onError?.('Unable to import rows to Firestore. Check admin permissions and connection.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Coverage Dashboard */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div>
          <h3 className="font-display text-base font-bold">{t('coverageDashboardTitle')}</h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-[#A8B7CA]">
            Live count of chapters, MCQs, short questions, long questions, and chapters that still have zero items.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
              <tr>
                <th className="px-3 py-2.5">Class / Subject</th>
                <th className="px-3 py-2.5">Chapters</th>
                <th className="px-3 py-2.5">MCQs</th>
                <th className="px-3 py-2.5">Short</th>
                <th className="px-3 py-2.5">Long</th>
                <th className="px-3 py-2.5">{t('chaptersWithZeroItems')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-[#1E3554]">
              {coverageRows.map((row) => (
                <tr key={`${row.classLevel}-${row.subject}`}>
                  <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white">
                    Class {row.classLevel} · {row.subjectName}
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums">{row.totalChapters}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums">{row.mcqCount}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums">{row.shortCount}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums">{row.longCount}</td>
                  <td className="px-3 py-2.5">
                    {row.missingChapters.length === 0 ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        0
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-300" title={row.missingChapters.join(', ')}>
                        <strong>{row.missingChapters.length}</strong>:{' '}
                        {row.missingChapters.slice(0, 3).join(', ')}
                        {row.missingChapters.length > 3 ? ` (+${row.missingChapters.length - 3} more)` : ''}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bulk Import Tool */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#28C7F7]" />
              <span>{t('bulkImportTitle')}</span>
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#A8B7CA]">
              {t('bulkImportSubtitle')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleDownloadTemplate('json')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:border-[#28C7F7] dark:border-[#1E3554]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('downloadTemplateJson')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadTemplate('csv')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:border-[#28C7F7] dark:border-[#1E3554]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{t('downloadTemplateCsv')}</span>
            </button>
          </div>
        </div>

        {!isOnline && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>You are offline. You can validate and preview files locally, then save to Firestore once reconnected.</span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-600 dark:text-[#A8B7CA]">Content Type</span>
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as BulkImportKind);
                setParseResult(null);
                setSaveSummary(null);
              }}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              {Object.entries(IMPORT_KIND_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-600 dark:text-[#A8B7CA]">Format</span>
            <select
              value={format}
              onChange={(e) => {
                setFormat(e.target.value as BulkImportFormat);
                setParseResult(null);
                setSaveSummary(null);
              }}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="json">JSON</option>
              <option value="csv">CSV</option>
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-600 dark:text-[#A8B7CA]">Upload File (.json / .csv)</span>
            <input
              type="file"
              accept=".json,.csv,application/json,text/csv"
              onChange={(e) => void handleFileChange(e)}
              className="block w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs file:me-2 file:rounded-md file:border-0 file:bg-[#28C7F7]/20 file:px-2.5 file:py-1 file:text-xs file:font-semibold dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </label>
        </div>

        <textarea
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            setSaveSummary(null);
          }}
          rows={7}
          placeholder={`Paste ${format.toUpperCase()} rows here or upload a file above...`}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleValidate}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#28C7F7] bg-[#28C7F7]/15 px-4 py-2 text-xs font-bold text-sky-900 dark:text-[#28C7F7]"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Validate &amp; Preview</span>
          </button>

          {parseResult && parseResult.validRows.length > 0 && (
            <button
              type="button"
              disabled={saving || !isOnline}
              onClick={() => void handleSaveToFirestore()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              <span>Save {parseResult.validRows.length} Valid Row(s) to Firestore</span>
            </button>
          )}
        </div>

        {saveSummary && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            Saved {saveSummary.saved} row(s) to Firestore{saveSummary.failed > 0 ? ` · ${saveSummary.failed} failed` : ''}.
          </div>
        )}

        {parseResult && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="rounded-lg border border-slate-200 px-3 py-1.5 font-mono dark:border-[#1E3554]">
                Total Rows: <strong>{parseResult.totalRows}</strong>
              </span>
              <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-emerald-700 dark:text-emerald-300">
                Valid: <strong>{parseResult.validRows.length}</strong>
              </span>
              <span className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 font-mono text-rose-700 dark:text-rose-300">
                Errors: <strong>{parseResult.errors.length}</strong>
              </span>
            </div>

            {parseResult.errors.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-rose-500/30 bg-rose-500/5">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="border-b border-rose-500/20 text-[11px] uppercase text-rose-700 dark:text-rose-300">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Field</th>
                      <th className="px-3 py-2">Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-rose-500/15">
                    {parseResult.errors.map((err, i) => (
                      <tr key={`${err.row}-${err.field}-${i}`}>
                        <td className="px-3 py-2 font-mono">{err.row === 0 ? 'File' : `#${err.row}`}</td>
                        <td className="px-3 py-2 font-mono font-semibold">{err.field}</td>
                        <td className="px-3 py-2 text-rose-800 dark:text-rose-200">
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>{err.message}</span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {parseResult.validRows.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-[#1E3554]">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Preview</th>
                      <th className="px-3 py-2">Class / Subject / Chapter</th>
                      <th className="px-3 py-2">Language</th>
                      <th className="px-3 py-2">Source Reference</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-[#1E3554]">
                    {parseResult.validRows.slice(0, 50).map((r) => (
                      <tr key={`${r.row}-${r.id}`}>
                        <td className="px-3 py-2 font-mono">#{r.row}</td>
                        <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">{r.previewTitle}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {r.classLevel} · {r.subject} · {r.chapterId}
                        </td>
                        <td className="px-3 py-2">{r.language}</td>
                        <td className="px-3 py-2 font-mono text-[11px]">{r.sourceReference || '—'}</td>
                        <td className="px-3 py-2 font-semibold">{r.contentStatus}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
