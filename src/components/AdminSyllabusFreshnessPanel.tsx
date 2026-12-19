import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, RotateCcw, Search, ShieldCheck } from 'lucide-react';
import { useEdu } from '../context/EduContext';
import { CURATED_STUDY_NOTES } from '../data/studyNotes';
import {
  clearSyllabusOverride,
  CURRENT_SYLLABUS_YEAR,
  loadSyllabusOverrides,
  resolveSyllabusMeta,
  saveSyllabusOverride,
  type SyllabusFreshnessStatus,
  type SyllabusItemType,
  type SyllabusMetadataItem,
} from '../utils/syllabusFreshness';

export const AdminSyllabusFreshnessPanel: React.FC<{ onFlash?: (msg: string) => void }> = ({ onFlash }) => {
  const { t, allTextbooks, allPapers, uploadedNotes, adminNotes, allSubjects } = useEdu();
  const [overrides, setOverrides] = useState(() => loadSyllabusOverrides());
  const [statusFilter, setStatusFilter] = useState<'all' | SyllabusFreshnessStatus>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | SyllabusItemType>('all');
  const [classFilter, setClassFilter] = useState<'all' | '9' | '10'>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftYear, setDraftYear] = useState('');
  const [draftSource, setDraftSource] = useState('');

  const allItems = useMemo<SyllabusMetadataItem[]>(() => {
    const books = allTextbooks.map((tb) =>
      resolveSyllabusMeta(
        {
          itemType: 'textbook',
          itemId: tb.id,
          title: tb.title,
          board: tb.board,
          classLevel: tb.classLevel,
          subject: tb.subject,
          yearHint: tb.edition,
          sourceHint: tb.officialPortalUrl ? 'STBB Portal Link' : 'STBB Catalog Entry',
          contentStatus: tb.contentStatus,
        },
        overrides
      )
    );

    const papers = allPapers.map((p) =>
      resolveSyllabusMeta(
        {
          itemType: 'paper',
          itemId: p.id,
          title: p.title,
          board: p.board,
          classLevel: p.classLevel,
          subject: p.subject,
          yearHint: p.year,
          sourceHint: p.sourceLabel || p.examType,
          contentStatus: p.contentStatus,
        },
        overrides
      )
    );

    const notesUploaded = uploadedNotes.map((n) =>
      resolveSyllabusMeta(
        {
          itemType: 'note',
          itemId: n.id,
          title: n.title,
          board: n.board,
          classLevel: n.classLevel,
          subject: n.subject,
          yearHint: n.year,
          sourceHint: 'Uploaded PDF Note',
          contentStatus: n.contentStatus,
        },
        overrides
      )
    );

    const notesStructured = adminNotes.map((n) =>
      resolveSyllabusMeta(
        {
          itemType: 'note',
          itemId: n.id,
          title: n.title,
          board: 'Sindh Board',
          classLevel: n.classLevel,
          subject: n.subject,
          yearHint: n.updatedAt,
          sourceHint: 'Structured Study Note',
          contentStatus: n.contentStatus,
        },
        overrides
      )
    );

    const notesCurated = CURATED_STUDY_NOTES.map((n) =>
      resolveSyllabusMeta(
        {
          itemType: 'note',
          itemId: n.id,
          title: n.title,
          board: 'Sindh Board',
          classLevel: n.classLevel,
          subject: n.subject,
          yearHint: n.sourceLabel,
          sourceHint: n.sourceLabel,
        },
        overrides
      )
    );

    return [...books, ...papers, ...notesUploaded, ...notesStructured, ...notesCurated];
  }, [allTextbooks, allPapers, uploadedNotes, adminNotes, overrides]);

  const counts = useMemo(() => {
    let verified = 0;
    let outdated = 0;
    let needsReview = 0;
    for (const item of allItems) {
      if (item.status === 'verified') verified += 1;
      else if (item.status === 'outdated') outdated += 1;
      else needsReview += 1;
    }
    return { total: allItems.length, verified, outdated, needsReview };
  }, [allItems]);

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const item of allItems) {
      if (typeof item.syllabusYear === 'number') years.add(item.syllabusYear);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [allItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (typeFilter !== 'all' && item.itemType !== typeFilter) return false;
      if (classFilter !== 'all' && item.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
      if (yearFilter !== 'all') {
        if (yearFilter === 'unset' && item.syllabusYear !== null && item.syllabusYear !== undefined) {
          return false;
        }
        if (yearFilter !== 'unset' && String(item.syllabusYear ?? '') !== yearFilter) {
          return false;
        }
      }
      if (q) {
        const hay = `${item.title} ${item.board} ${item.subject} ${item.source} ${item.syllabusYear ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, statusFilter, typeFilter, classFilter, subjectFilter, yearFilter, search]);

  function markStatus(item: SyllabusMetadataItem, status: SyllabusFreshnessStatus) {
    const today = new Date().toISOString().slice(0, 10);
    const next = saveSyllabusOverride(item.itemKey, {
      status,
      syllabusYear: item.syllabusYear ?? CURRENT_SYLLABUS_YEAR,
      lastVerifiedDate: status === 'verified' ? today : item.lastVerifiedDate ?? undefined,
      source: item.source !== 'Unverified source' ? item.source : undefined,
    });
    setOverrides(next);
    onFlash?.(
      status === 'verified'
        ? `Marked "${item.title}" as Verified (${today}).`
        : `Marked "${item.title}" as Outdated.`
    );
  }

  function startEdit(item: SyllabusMetadataItem) {
    setEditingKey(item.itemKey);
    setDraftYear(item.syllabusYear ? String(item.syllabusYear) : '');
    setDraftSource(item.source === 'Unverified source' ? '' : item.source);
  }

  function saveEdit(item: SyllabusMetadataItem) {
    const parsedYear = draftYear.trim() ? Number.parseInt(draftYear.trim(), 10) : undefined;
    const validYear =
      parsedYear !== undefined && Number.isFinite(parsedYear) && parsedYear >= 1990 && parsedYear <= 2035
        ? parsedYear
        : undefined;
    const next = saveSyllabusOverride(item.itemKey, {
      syllabusYear: validYear,
      source: draftSource.trim() || 'Unverified source',
    });
    setOverrides(next);
    setEditingKey(null);
    onFlash?.(`Updated syllabus metadata for "${item.title}".`);
  }

  function handleResetItem(item: SyllabusMetadataItem) {
    const next = clearSyllabusOverride(item.itemKey);
    setOverrides(next);
    onFlash?.(`Reset freshness override for "${item.title}".`);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#28C7F7]" />
              <span>{t('syllabusFreshnessTitle')}</span>
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#A8B7CA]">
              Items older than STBB syllabus baseline <strong>{CURRENT_SYLLABUS_YEAR}</strong> are automatically flagged as <strong>Outdated</strong> until verified. Changes apply live across Textbooks, Past Papers, and Notes.
            </p>
          </div>
          <span className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-700 dark:text-[#28C7F7]">
            Local browser overrides active
          </span>
        </div>

        {/* Counts */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-[#1E3554] p-3">
            <p className="text-slate-500">{t('allLabel')}</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums">{counts.total}</p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3">
            <p className="text-emerald-700 dark:text-emerald-300">{t('syllabusVerified')}</p>
            <p className="mt-1 font-mono text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {counts.verified}
            </p>
          </div>
          <div className="rounded-xl border border-slate-300/60 dark:border-[#1E3554] p-3">
            <p className="text-slate-600 dark:text-[#A8B7CA]">{t('syllabusNeedsReview')}</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums">{counts.needsReview}</p>
          </div>
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/5 p-3">
            <p className="text-amber-800 dark:text-amber-300">{t('syllabusOutdated')}</p>
            <p className="mt-1 font-mono text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {counts.outdated}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, board, source, year..."
              className="w-full min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-white"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SyllabusFreshnessStatus)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          >
            <option value="all">All Statuses</option>
            <option value="outdated">{t('syllabusOutdated')}</option>
            <option value="needs-review">{t('syllabusNeedsReview')}</option>
            <option value="verified">{t('syllabusVerified')}</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'all' | SyllabusItemType)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          >
            <option value="all">All Types</option>
            <option value="textbook">Textbooks</option>
            <option value="paper">Past Papers</option>
            <option value="note">Notes</option>
          </select>
          <select
            aria-label={t('syllabusYearLabel')}
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          >
            <option value="all">{t('syllabusYearFilterAll')}</option>
            <option value="unset">{t('syllabusYearUnset')}</option>
            {availableYears.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value as 'all' | '9' | '10')}
              className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="all">All Classes</option>
              <option value="9">Class 9</option>
              <option value="10">Class 10</option>
            </select>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              <option value="all">All Subjects</option>
              {allSubjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Items List */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#12243A] divide-y divide-slate-200 dark:divide-[#1E3554]">
        {filtered.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500">No materials match these filters.</p>
        ) : (
          filtered.slice(0, 80).map((item) => {
            const isEditing = editingKey === item.itemKey;
            const hasOverride = Boolean(overrides[item.itemKey]);
            const StatusIcon =
              item.status === 'outdated' ? AlertTriangle : item.status === 'verified' ? CheckCircle2 : Clock;
            const statusCls =
              item.status === 'outdated'
                ? 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                : item.status === 'verified'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-300/70 bg-slate-100 text-slate-600 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#A8B7CA]';

            return (
              <div key={item.itemKey} className="p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span className="uppercase tracking-wide text-sky-700 dark:text-[#28C7F7]">
                        {item.itemType}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-[#A8B7CA]">
                        {item.board} · Class {item.classLevel} · {item.subject.toUpperCase()}
                      </span>
                      <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${statusCls}`}>
                        <StatusIcon className="h-3 w-3" />
                        <span>
                          {item.syllabusYear ? `${t('syllabusYearLabel')} ${item.syllabusYear}` : t('syllabusYearUnset')}
                        </span>
                      </span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                      {item.lastVerifiedDate
                        ? `${t('lastVerifiedLabel')}: ${item.lastVerifiedDate}`
                        : t('notYetVerified')}
                      {' · '}
                      {t('sourceLabelText')}: {item.source}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => markStatus(item, 'verified')}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{t('markVerified')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => markStatus(item, 'outdated')}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>{t('markOutdated')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => (isEditing ? setEditingKey(null) : startEdit(item))}
                      className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-[#1E3554] dark:hover:bg-[#0D1B2D]"
                    >
                      {isEditing ? 'Cancel' : 'Edit Year/Source'}
                    </button>
                    {hasOverride && (
                      <button
                        type="button"
                        onClick={() => handleResetItem(item)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-500 hover:text-rose-500 dark:border-[#1E3554]"
                        title="Reset override"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#A8B7CA] mb-1">
                        {t('syllabusYearLabel')}
                      </label>
                      <input
                        type="number"
                        min={1990}
                        max={2035}
                        value={draftYear}
                        onChange={(e) => setDraftYear(e.target.value)}
                        placeholder={String(CURRENT_SYLLABUS_YEAR)}
                        className="w-28 min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                      />
                    </div>
                    <div className="flex-1 min-w-[200px]">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-[#A8B7CA] mb-1">
                        {t('sourceLabelText')}
                      </label>
                      <input
                        type="text"
                        value={draftSource}
                        onChange={(e) => setDraftSource(e.target.value)}
                        placeholder="e.g., STBB Jamshoro Official Revised Edition"
                        className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => saveEdit(item)}
                      className="min-h-[38px] rounded-lg bg-[#28C7F7] px-4 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                    >
                      Save
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
