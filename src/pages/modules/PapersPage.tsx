import React, { useEffect, useMemo, useState } from 'react';
import { ExternalStudyResources } from '../../components/ExternalStudyResources';
import {
  AlertCircle,
  Bookmark,
  Download,
  ExternalLink,
  Eye,
  FileUp,
  Link2,
  LogIn,
  Search,
  ShieldCheck,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { LocalDiskStorageNote } from '../../components/LocalDiskStorageNote';
import { PdfInlineViewer } from '../../components/PdfInlineViewer';
import { SaveOfflineButton } from '../../components/SaveOfflineButton';
import { SyllabusBadge } from '../../components/SyllabusBadge';
import { CardSkeleton, EmptyState } from '../../components/UiStates';
import { useEdu } from '../../context/EduContext';
import { useUploads } from '../../context/UploadContext';
import type {
  BoardName,
  ClassLevel,
  MediumLanguage,
  PaperExamType,
  PaperVerificationStatus,
  PastPaper,
  SubjectId,
} from '../../types/edu';
import {
  getPdfDeliveryUrl,
  getPdfDownloadUrl,
  isCacheablePdfUrl,
} from '../../utils/offlineCache';
import { formatFileSizeMb, isValidPdfSelection } from '../../utils/uploadTextbookPdf';

const VERIFICATION_LABEL: Record<PaperVerificationStatus, string> = {
  'verified-official': 'Official Board Resource',
  'model-paper': 'Official Model Paper',
  'practice-paper': 'Practice Paper',
  'independent-archive': 'Independent Archive',
};

export const PapersPage: React.FC<{ savedOnly?: boolean }> = ({ savedOnly = false }) => {
  const {
    t,
    allPapers,
    allSubjects,
    isLoadingPapers,
    savedPaperIds,
    toggleSavePaper,
    recordRecentOpened,
    authSession,
    signInWithGoogleAccount,
    isOnline,
    lowBandwidth,
    setLowBandwidth,
  } = useEdu();
  const isAdmin = authSession?.role === 'admin';
  const { uploads, startPaperUpload, cancelUpload } = useUploads();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'all' | ClassLevel>('all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');
  const [boardFilter, setBoardFilter] = useState<'all' | BoardName>('all');
  const [languageFilter, setLanguageFilter] = useState<'all' | MediumLanguage>('all');
  const [yearFilter, setYearFilter] = useState<'all' | string>('all');
  const [eraFilter, setEraFilter] = useState<'all' | '2024-2026' | '2020-2023' | '2015-2019' | '2010-2014'>('all');
  const [solutionFilter, setSolutionFilter] = useState<'all' | 'Solved' | 'Unsolved' | 'Marking Scheme'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PaperVerificationStatus>('all');
  const [groupByYear, setGroupByYear] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'year-desc' | 'title'>('year-desc');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [previewPaper, setPreviewPaper] = useState<PastPaper | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [targetPaper, setTargetPaper] = useState<PastPaper | null>(null);

  // Upload / Add Paper Form
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState<SubjectId>('biology');
  const [newClass, setNewClass] = useState<ClassLevel>('10');
  const [newBoard, setNewBoard] = useState<BoardName>('BISE Hyderabad');
  const [newYear, setNewYear] = useState(2024);
  const [newExamType, setNewExamType] = useState<PaperExamType>('Practice Paper');
  const [newLang, setNewLang] = useState<MediumLanguage>('English');
  const [newSolution, setNewSolution] = useState<'Solved' | 'Unsolved' | 'Marking Scheme'>('Unsolved');
  const [newRepeated, setNewRepeated] = useState(false);
  const [newDesc, setNewDesc] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [submitErr, setSubmitErr] = useState('');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  const activeJob = useMemo(
    () => (activeJobId ? uploads.find((u) => u.id === activeJobId) || null : null),
    [activeJobId, uploads]
  );
  const isUploading = activeJob?.phase === 'uploading' || activeJob?.phase === 'finalizing';

  useEffect(() => {
    const requestedPaperId = searchParams.get('paper');
    if (requestedPaperId && allPapers.length > 0) {
      const found = allPapers.find((p) => p.id === requestedPaperId);
      if (found) {
        setPreviewPaper(found);
        setSearchParams({}, { replace: true });
        return;
      }
    }
    if (searchParams.get('upload') === '1' && isAdmin) {
      openUploadModal();
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, isAdmin, allPapers]);

  useEffect(() => {
    if (!activeJob) return;
    if (activeJob.phase === 'completed') {
      setModalOpen(false);
      setActiveJobId(null);
      setNewTitle('');
      setNewDesc('');
      setNewUrl('');
      setPdfFile(null);
      setTargetPaper(null);
    } else if (activeJob.phase === 'error' || activeJob.phase === 'cancelled') {
      setSubmitErr(activeJob.error || 'Upload did not complete.');
    }
  }, [activeJob]);

  const availableYears = useMemo(
    () => Array.from(new Set(allPapers.map((p) => String(p.year)))).sort((a, b) => Number(b) - Number(a)),
    [allPapers]
  );

  const filteredPapers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allPapers.filter((p) => {
      if (savedOnly && !savedPaperIds.includes(p.id)) return false;
      if (classFilter !== 'all' && p.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && p.subject !== subjectFilter) return false;
      if (boardFilter !== 'all' && p.board !== boardFilter) return false;
      if (languageFilter !== 'all' && (p.language || 'English') !== languageFilter) return false;
      if (yearFilter !== 'all' && String(p.year) !== yearFilter) return false;
      if (eraFilter === '2024-2026' && (p.year < 2024 || p.year > 2026)) return false;
      if (eraFilter === '2020-2023' && (p.year < 2020 || p.year > 2023)) return false;
      if (eraFilter === '2015-2019' && (p.year < 2015 || p.year > 2019)) return false;
      if (eraFilter === '2010-2014' && (p.year < 2010 || p.year > 2014)) return false;
      if (solutionFilter !== 'all' && (p.solutionStatus || 'Unsolved') !== solutionFilter) return false;
      if (statusFilter !== 'all' && p.verificationStatus !== statusFilter) return false;
      if (q) {
        const hay = `${p.title} ${p.board} ${p.year} ${p.description} ${p.extractedSnippet || ''} ${
          p.extractedText || ''
        } ${p.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'year-desc') return [...list].sort((a, b) => b.year - a.year);
    if (sortBy === 'title') return [...list].sort((a, b) => a.title.localeCompare(b.title));
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [
    allPapers,
    savedOnly,
    savedPaperIds,
    classFilter,
    subjectFilter,
    boardFilter,
    languageFilter,
    yearFilter,
    eraFilter,
    solutionFilter,
    statusFilter,
    search,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredPapers.length / pageSize));
  const paginated = groupByYear ? filteredPapers : filteredPapers.slice((page - 1) * pageSize, page * pageSize);

  const groupedYearEntries = useMemo(() => {
    if (!groupByYear) return [];
    const groups = new Map<number, PastPaper[]>();
    for (const p of filteredPapers) {
      groups.set(p.year, [...(groups.get(p.year) || []), p]);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0] - a[0]);
  }, [groupByYear, filteredPapers]);

  function openUploadModal(prefill?: PastPaper) {
    setSubmitErr('');
    setActiveJobId(null);
    setPdfFile(null);
    setTargetPaper(prefill || null);
    if (prefill) {
      setNewTitle(prefill.title);
      setNewSubject(prefill.subject);
      setNewClass(prefill.classLevel);
      setNewBoard(prefill.board);
      setNewYear(prefill.year);
      setNewExamType(prefill.examType);
      setNewLang(prefill.language || 'English');
      setNewSolution(prefill.solutionStatus || 'Unsolved');
      setNewRepeated(Boolean(prefill.isRepeated));
      setNewDesc(prefill.description || '');
      setNewUrl('');
    } else {
      setNewTitle('');
      setNewSubject(subjectFilter !== 'all' ? subjectFilter : 'biology');
      setNewClass(classFilter !== 'all' ? classFilter : '10');
      setNewBoard(boardFilter !== 'all' ? boardFilter : 'BISE Hyderabad');
      setNewYear(2024);
      setNewExamType('Practice Paper');
      setNewLang(languageFilter !== 'all' ? languageFilter : 'English');
      setNewSolution('Unsolved');
      setNewRepeated(false);
      setNewDesc('');
      setNewUrl('');
    }
    setModalOpen(true);
  }

  function handleSelectPdfFile(file: File | null) {
    if (!file) return;
    const err = isValidPdfSelection(file);
    if (err) {
      setSubmitErr(err);
      return;
    }
    setSubmitErr('');
    setPdfFile(file);
    if (!newTitle.trim()) {
      const cleanedName = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      if (cleanedName) setNewTitle(cleanedName);
    }
  }

  function handleAddPaper(e: React.FormEvent) {
    e.preventDefault();
    if (isUploading) return;
    if (!newTitle.trim()) {
      setSubmitErr('Please provide a clear paper title.');
      return;
    }
    if (!pdfFile && !newUrl.trim()) {
      setSubmitErr('Please upload a PDF file from your device or enter an external PDF URL.');
      return;
    }
    setSubmitErr('');
    const verificationStatus: PaperVerificationStatus =
      newExamType === 'Official Model Paper' ? 'model-paper' : 'practice-paper';

    const jobId = startPaperUpload({
      file: pdfFile,
      token: authSession?.token,
      targetPaperId: targetPaper?.id,
      title: newTitle.trim(),
      subject: newSubject,
      classLevel: newClass,
      board: newBoard,
      year: newYear,
      examType: newExamType,
      verificationStatus,
      language: newLang,
      solutionStatus: newSolution,
      isRepeated: newRepeated,
      description: newDesc.trim() || `${newBoard} Class ${newClass} ${newSubject} resource.`,
      url: newUrl.trim() || undefined,
    });
    setActiveJobId(jobId);
  }

  return (
    <div className="space-y-6">
      <ExternalStudyResources mode="papers" />
      {/* Top Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
              {savedOnly ? t('savedPapers') : t('pastPapers')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              Admin-verified official model papers, practice sets, and independent Sindh Board archives (2010–Present) with offline PDF caching and extracted text search.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLowBandwidth(!lowBandwidth)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                lowBandwidth
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-[#1E3554] text-slate-600 dark:text-[#A8B7CA]'
              }`}
            >
              <Wifi className="h-3.5 w-3.5" />
              <span>{lowBandwidth ? t('lowBandwidthOn') : t('lowBandwidthOff')}</span>
            </button>
            {isAdmin ? (
              <>
                <button
                  type="button"
                  disabled={!isOnline}
                  title={!isOnline ? t('offlineUploadsNotice') : undefined}
                  onClick={() => openUploadModal()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload Past Paper PDF</span>
                </button>
                <Link
                  to="/app/admin?tab=pdf-uploads&type=past-paper"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-700 dark:text-[#28C7F7] hover:bg-sky-500/20 whitespace-nowrap shrink-0"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span>Bulk PDF Queue</span>
                </Link>
              </>
            ) : (
              <Link
                to="/app/admin?tab=pdf-uploads&type=past-paper"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-3.5 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Admin PDF Upload</span>
              </Link>
            )}
          </div>
        </div>
        {!isOnline && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
            {t('offlineUploadsNotice')}
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, board, or year..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => {
              setClassFilter(e.target.value as 'all' | ClassLevel);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
          >
            <option value="all">{t('allClasses')}</option>
            <option value="9">{t('class9')}</option>
            <option value="10">{t('class10')}</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value as 'all' | SubjectId);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
          >
            <option value="all">{t('allSubjects')}</option>
            {allSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={boardFilter}
            onChange={(e) => {
              setBoardFilter(e.target.value as 'all' | BoardName);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
          >
            <option value="all">All Boards</option>
            <option value="BISE Hyderabad">BISE Hyderabad</option>
            <option value="BSEK Karachi">BSEK Karachi</option>
            <option value="Sindh Textbook Board">Sindh Textbook Board</option>
            <option value="Independent Archive">Independent Archive</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'year-desc' | 'title')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
          >
            <option value="newest">Sort: Recently Added</option>
            <option value="year-desc">Sort: Year (Newest)</option>
            <option value="title">Sort: Title (A–Z)</option>
          </select>
        </div>

        {/* Extended Language, Year & Solution Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
            >
              <option value="all">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            <select
              value={languageFilter}
              onChange={(e) => {
                setLanguageFilter(e.target.value as 'all' | MediumLanguage);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
            >
              <option value="all">All Languages</option>
              <option value="English">English</option>
              <option value="Urdu">Urdu</option>
              <option value="Sindhi">Sindhi</option>
            </select>

            <select
              value={solutionFilter}
              onChange={(e) => {
                setSolutionFilter(e.target.value as 'all' | 'Solved' | 'Unsolved' | 'Marking Scheme');
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
            >
              <option value="all">Solved / Unsolved</option>
              <option value="Solved">Solved</option>
              <option value="Unsolved">Unsolved</option>
              <option value="Marking Scheme">Marking Scheme</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setGroupByYear((v) => !v)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              groupByYear
                ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]'
                : 'border-slate-200 dark:border-[#1E3554] text-slate-600 dark:text-[#A8B7CA]'
            }`}
          >
            {groupByYear ? 'Year-Wise Grouping: On' : 'Group by Year'}
          </button>
        </div>

        {/* 2010–Present Era Quick Filters + Verification Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: '2010–Present Archive' },
                { id: '2024-2026', label: '2024–2026' },
                { id: '2020-2023', label: '2020–2023' },
                { id: '2015-2019', label: '2015–2019' },
                { id: '2010-2014', label: '2010–2014' },
              ] as const
            ).map((era) => (
              <button
                key={era.id}
                type="button"
                onClick={() => {
                  setEraFilter(era.id);
                  setPage(1);
                }}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  eraFilter === era.id
                    ? 'bg-sky-500/20 text-sky-700 border border-sky-500/40 dark:text-[#28C7F7]'
                    : 'border border-slate-200 dark:border-[#1E3554] text-slate-600 dark:text-[#A8B7CA]'
                }`}
              >
                {era.label}
              </button>
            ))}
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-[#A8B7CA] tabular-nums">
            {filteredPapers.length} papers matching
          </span>
        </div>

        {/* Verification filter tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'All Verification Levels' },
              { id: 'model-paper', label: 'Official Model Papers' },
              { id: 'verified-official', label: 'Official Board Portals' },
              { id: 'independent-archive', label: 'Independent Archives' },
              { id: 'practice-paper', label: 'Practice Papers' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setStatusFilter(tab.id);
                setPage(1);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[#28C7F7] text-[#07111F] font-bold'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#0D1B2D] dark:text-[#A8B7CA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      {isLoadingPapers && paginated.length === 0 ? (
        <CardSkeleton count={4} />
      ) : paginated.length === 0 ? (
        <EmptyState
          title={savedOnly ? 'No saved papers yet' : t('noResults')}
          description={
            savedOnly
              ? 'Bookmark papers from the Past Paper Library so you can open them quickly for exam revision.'
              : 'Adjust your class, subject, board, or search filters to view matching Sindh Board past papers.'
          }
          actionLabel="Reset Filters"
          onAction={() => {
            setSearch('');
            setClassFilter('all');
            setSubjectFilter('all');
            setBoardFilter('all');
            setLanguageFilter('all');
            setYearFilter('all');
            setEraFilter('all');
            setSolutionFilter('all');
            setStatusFilter('all');
          }}
        />
      ) : groupByYear ? (
        <div className="space-y-6">
          {groupedYearEntries.map(([yearNum, items]) => (
            <div key={yearNum} className="space-y-3">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-[#1E3554] pb-2">
                {yearNum} Papers ({items.length})
              </h3>
              <div className="grid gap-4 md:grid-cols-2">
                {items.map((paper) => {
                  const isSaved = savedPaperIds.includes(paper.id);
                  const downloadHref = paper.pdfDataUrl || paper.url;
                  return (
                    <article
                      key={paper.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-xs font-medium text-slate-500 dark:text-[#A8B7CA]">
                            {paper.board} · Class {paper.classLevel} · {paper.subject.toUpperCase()} · {paper.language || 'English'}
                            {paper.solutionStatus ? ` · ${paper.solutionStatus}` : ''}
                            {paper.isRepeated ? ' · Repeated Topic' : ''}
                          </p>
                          <button
                            type="button"
                            onClick={() => toggleSavePaper(paper.id)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold shrink-0 ${
                              isSaved
                                ? 'border-[#28C7F7]/50 bg-sky-50 text-sky-700 dark:bg-[#0D1B2D] dark:text-[#28C7F7]'
                                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#A8B7CA]'
                            }`}
                          >
                            <Bookmark className="h-3.5 w-3.5" />
                            <span>{isSaved ? t('bookmarked') : t('bookmark')}</span>
                          </button>
                        </div>
                        <h3 className="mt-1.5 font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">{paper.title}</h3>
                        <p className="mt-1.5 text-xs font-medium text-sky-700 dark:text-[#28C7F7] flex items-center gap-1.5">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>{VERIFICATION_LABEL[paper.verificationStatus]} — {paper.examType}</span>
                        </p>
                        <div className="mt-2">
                          <SyllabusBadge
                            showDetails
                            itemType="paper"
                            itemId={paper.id}
                            title={paper.title}
                            board={paper.board}
                            classLevel={paper.classLevel}
                            subject={paper.subject}
                            yearHint={paper.year}
                            sourceHint={paper.sourceLabel || paper.examType}
                            contentStatus={paper.contentStatus}
                          />
                        </div>
                        <p className="mt-2 text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">{paper.description}</p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-[#1E3554] pt-3">
                        <span className="text-xs text-slate-400 dark:text-[#A8B7CA] tabular-nums">
                          {paper.sourceLabel}
                          {paper.fileSizeBytes ? ` · ${formatFileSizeMb(paper.fileSizeBytes)}` : ''}
                          {paper.pageCount ? ` · ${paper.pageCount}p` : ''}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewPaper(paper);
                              recordRecentOpened({
                                id: paper.id,
                                type: 'paper',
                                title: paper.title,
                                subtitle: `${paper.board} · Class ${paper.classLevel}`,
                                route: '/app/papers',
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#0D1B2D] whitespace-nowrap"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>{t('viewPaper')}</span>
                          </button>
                          {isAdmin &&
                            !paper.pdfDataUrl &&
                            !paper.url?.startsWith('/api/papers/file/') && (
                              <button
                                type="button"
                                onClick={() => openUploadModal(paper)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] hover:border-[#28C7F7] whitespace-nowrap"
                              >
                                <Upload className="h-3.5 w-3.5" />
                                <span>Upload PDF</span>
                              </button>
                            )}
                          {downloadHref && (
                            <a
                              href={downloadHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={paper.fileName || undefined}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>{t('downloadPdf')}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {paginated.map((paper) => {
            const isSaved = savedPaperIds.includes(paper.id);
            const downloadHref = paper.pdfDataUrl || paper.url;
            const isDirectPdf = Boolean(
              paper.pdfDataUrl || paper.url?.startsWith('/api/papers/file/') || paper.url?.endsWith('.pdf')
            );
            return (
              <article
                key={paper.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs font-medium text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                      {paper.board} · Class {paper.classLevel} · {paper.subject.toUpperCase()} · {paper.year} · {paper.language || 'English'}
                      {paper.solutionStatus ? ` · ${paper.solutionStatus}` : ''}
                      {paper.isRepeated ? ' · Repeated Topic' : ''}
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleSavePaper(paper.id)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold shrink-0 ${
                        isSaved
                          ? 'border-[#28C7F7]/50 bg-sky-50 text-sky-700 dark:bg-[#0D1B2D] dark:text-[#28C7F7]'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#A8B7CA]'
                      }`}
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                      <span>{isSaved ? t('bookmarked') : t('bookmark')}</span>
                    </button>
                  </div>

                  <h3 className="mt-1.5 font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {paper.title}
                  </h3>

                  <p className="mt-1.5 text-xs font-medium text-sky-700 dark:text-[#28C7F7] flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      {VERIFICATION_LABEL[paper.verificationStatus]} — {paper.examType}
                    </span>
                  </p>
                  <div className="mt-2">
                    <SyllabusBadge
                      showDetails
                      itemType="paper"
                      itemId={paper.id}
                      title={paper.title}
                      board={paper.board}
                      classLevel={paper.classLevel}
                      subject={paper.subject}
                      yearHint={paper.year}
                      sourceHint={paper.sourceLabel || paper.examType}
                      contentStatus={paper.contentStatus}
                    />
                  </div>

                  <p className="mt-2 text-sm text-slate-600 dark:text-[#A8B7CA] leading-relaxed">{paper.description}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-[#1E3554] pt-3">
                  <span className="text-xs text-slate-400 dark:text-[#A8B7CA] tabular-nums">
                    {paper.sourceLabel}
                    {paper.fileSizeBytes ? ` · ${formatFileSizeMb(paper.fileSizeBytes)}` : ''}
                    {paper.pageCount ? ` · ${paper.pageCount}p` : ''}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewPaper(paper);
                          recordRecentOpened({
                            id: paper.id,
                            type: 'paper',
                            title: paper.title,
                            subtitle: `${paper.board} · Class ${paper.classLevel}`,
                            route: '/app/papers',
                          });
                        }}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-50 dark:hover:bg-[#0D1B2D] whitespace-nowrap touch-manipulation"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{t('viewPaper')}</span>
                      </button>
                      <SaveOfflineButton
                        id={`paper:${paper.id}`}
                        kind="paper"
                        title={paper.title}
                        subject={paper.subject}
                        classLevel={paper.classLevel}
                        board={paper.board}
                        summary={paper.description}
                        content={paper.extractedText || paper.extractedSnippet || `${paper.title}\n${paper.board} · Class ${paper.classLevel} · ${paper.year}\n${paper.description}`}
                        sourceUrl={paper.url && isCacheablePdfUrl(paper.url) ? paper.url : undefined}
                        fileName={paper.fileName}
                        route="/app/papers"
                      />
                      <LocalDiskStorageNote url={paper.url} />
                      {isAdmin && !isDirectPdf && (
                        <button
                          type="button"
                          onClick={() => openUploadModal(paper)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC] hover:border-[#28C7F7] whitespace-nowrap"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>Upload PDF</span>
                        </button>
                      )}
                      {downloadHref && (
                        <a
                          href={isDirectPdf ? getPdfDownloadUrl(downloadHref) : downloadHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={paper.fileName || undefined}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap touch-manipulation"
                        >
                          {isDirectPdf ? (
                            <>
                              <Download className="h-3.5 w-3.5" />
                              <span>{t('downloadPdf')}</span>
                            </>
                          ) : (
                            <>
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Open Portal</span>
                            </>
                          )}
                        </a>
                      )}
                    </div>
                  </div>
                </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {!groupByYear && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <span className="font-mono text-xs text-slate-500 dark:text-[#A8B7CA]">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page === totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {/* PDF & Metadata Preview Modal */}
      {previewPaper && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07111F]/80 p-4">
          <div className="w-full max-w-4xl rounded-2xl border border-slate-700 bg-white dark:border-[#1E3554] dark:bg-[#12243A] overflow-hidden shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#1E3554] px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC] truncate">
                  {previewPaper.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                  {previewPaper.board} · {VERIFICATION_LABEL[previewPaper.verificationStatus]}
                  {previewPaper.fileSizeBytes ? ` · ${formatFileSizeMb(previewPaper.fileSizeBytes)}` : ''}
                  {previewPaper.pageCount ? ` · ${previewPaper.pageCount} pages` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {(previewPaper.pdfDataUrl ||
                  previewPaper.url?.startsWith('/api/papers/file/') ||
                  previewPaper.url?.endsWith('.pdf')) && (
                  <>
                    <a
                      href={getPdfDeliveryUrl(previewPaper.pdfDataUrl || previewPaper.url || '', lowBandwidth)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#F8FAFC] dark:hover:bg-[#0D1B2D] touch-manipulation"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Full Tab</span>
                    </a>
                    <a
                      href={getPdfDownloadUrl(previewPaper.pdfDataUrl || previewPaper.url || '')}
                      download={previewPaper.fileName || undefined}
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] touch-manipulation"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{t('downloadPdf')}</span>
                    </a>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewPaper(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-[#0D1B2D]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="p-5">
              {previewPaper.pdfDataUrl ||
              isCacheablePdfUrl(previewPaper.url) ||
              previewPaper.url?.toLowerCase().endsWith('.pdf') ? (
                <PdfInlineViewer
                  url={getPdfDeliveryUrl(previewPaper.pdfDataUrl || previewPaper.url || '', lowBandwidth)}
                  title={previewPaper.title}
                  fileName={previewPaper.fileName}
                  lowBandwidth={lowBandwidth}
                  heightClass="h-[65vh]"
                  saveOfflineMeta={{
                    id: `paper:${previewPaper.id}`,
                    kind: 'paper',
                    subject: previewPaper.subject,
                    classLevel: previewPaper.classLevel,
                    board: previewPaper.board,
                    summary: previewPaper.description,
                    content:
                      previewPaper.extractedText ||
                      previewPaper.extractedSnippet ||
                      `${previewPaper.title}\n${previewPaper.board} · Class ${previewPaper.classLevel} · ${previewPaper.year}\n${previewPaper.description}`,
                    route: '/app/papers',
                  }}
                />
              ) : (
                <div className="space-y-4 py-6">
                  <p className="text-sm text-slate-700 dark:text-[#A8B7CA] leading-relaxed">
                    {previewPaper.description}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                    Source: {previewPaper.sourceLabel} · Classification: {previewPaper.examType}
                  </p>
                  {previewPaper.url && (
                    <a
                      href={previewPaper.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>Open External Resource</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Upload Past Paper PDF Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-paper-modal-title"
        >
          <form
            onSubmit={handleAddPaper}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-[#1E3554] pb-3">
              <div>
                <h3 id="upload-paper-modal-title" className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {targetPaper ? 'Attach PDF to Past Paper' : 'Upload Past Paper PDF'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                  Upload Class 9 &amp; 10 past paper PDFs up to 500 MB. Uploads keep running in the background if you switch pages.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-[#1E3554] dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!isOnline && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-200">
                {t('offlineUploadsNotice')}
              </div>
            )}

            {!authSession && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                <span>Sign in with Google first to publish uploaded past paper PDFs to the cloud library.</span>
                <button
                  type="button"
                  onClick={() => void signInWithGoogleAccount()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  <span>Sign in with Google</span>
                </button>
              </div>
            )}

            {/* Drag & Drop / Device PDF Picker */}
            <label
              onDragOver={(ev) => {
                ev.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(ev) => {
                ev.preventDefault();
                setDragActive(false);
                handleSelectPdfFile(ev.dataTransfer.files?.[0] || null);
              }}
              className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
                dragActive
                  ? 'border-[#28C7F7] bg-[#28C7F7]/10'
                  : 'border-slate-300 bg-slate-50 hover:border-[#28C7F7] dark:border-[#1E3554] dark:bg-[#0D1B2D]'
              }`}
            >
              <FileUp className="h-6 w-6 text-[#28C7F7]" />
              <span className="text-xs font-bold text-slate-900 dark:text-white">
                {pdfFile ? pdfFile.name : 'Choose a Past Paper PDF or drag and drop here'}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                {pdfFile
                  ? `Selected size: ${formatFileSizeMb(pdfFile.size)} · Ready for background chunked upload`
                  : 'PDF format · Large booklets supported (200 MB – 500 MB)'}
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={isUploading}
                onChange={(e) => handleSelectPdfFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>

            {targetPaper && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-800 dark:text-[#28C7F7]">
                <span className="truncate">Attaching PDF to: {targetPaper.title}</span>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => setTargetPaper(null)}
                  className="font-semibold underline shrink-0"
                >
                  Add as new paper instead
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Paper Title</label>
              <input
                type="text"
                required
                disabled={isUploading}
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., BISE Hyderabad Class 10 Physics Annual Paper 2024"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Class</label>
                <select
                  value={newClass}
                  disabled={isUploading}
                  onChange={(e) => setNewClass(e.target.value as ClassLevel)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="9">Class 9</option>
                  <option value="10">Class 10</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Subject</label>
                <select
                  value={newSubject}
                  disabled={isUploading}
                  onChange={(e) => setNewSubject(e.target.value as SubjectId)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {allSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Board</label>
                <select
                  value={newBoard}
                  disabled={isUploading}
                  onChange={(e) => setNewBoard(e.target.value as BoardName)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="BISE Hyderabad">BISE Hyderabad</option>
                  <option value="BSEK Karachi">BSEK Karachi</option>
                  <option value="Sindh Textbook Board">Sindh Textbook Board</option>
                  <option value="Independent Archive">Independent Archive</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Type</label>
                <select
                  value={newExamType}
                  disabled={isUploading}
                  onChange={(e) => setNewExamType(e.target.value as PaperExamType)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="Practice Paper">Practice Paper</option>
                  <option value="Annual Past Paper">Annual Past Paper</option>
                  <option value="Official Model Paper">Official Model Paper</option>
                  <option value="Guess / Target Paper">Guess / Target Paper</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Medium</label>
                <select
                  value={newLang}
                  disabled={isUploading}
                  onChange={(e) => setNewLang(e.target.value as MediumLanguage)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="English">English</option>
                  <option value="Urdu">Urdu</option>
                  <option value="Sindhi">Sindhi</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Solution</label>
                <select
                  value={newSolution}
                  disabled={isUploading}
                  onChange={(e) => setNewSolution(e.target.value as 'Solved' | 'Unsolved' | 'Marking Scheme')}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="Unsolved">Unsolved</option>
                  <option value="Solved">Solved</option>
                  <option value="Marking Scheme">Marking Scheme</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Year</label>
                <input
                  type="number"
                  min={2010}
                  max={2030}
                  disabled={isUploading}
                  value={newYear}
                  onChange={(e) => setNewYear(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 flex items-center gap-1">
                  <Link2 className="h-3.5 w-3.5" /> External PDF URL (Optional)
                </label>
                <input
                  type="url"
                  disabled={isUploading}
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="https://... (if no PDF file)"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-[#A8B7CA] cursor-pointer">
              <input
                type="checkbox"
                disabled={isUploading}
                checked={newRepeated}
                onChange={(e) => setNewRepeated(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Mark as frequently repeated board exam paper</span>
            </label>

            <div>
              <label className="block text-xs font-medium mb-1">Description (Optional)</label>
              <textarea
                rows={2}
                disabled={isUploading}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Topics covered, shift, or solution notes..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>

            {activeJob && isUploading && (
              <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                  <span>
                    {activeJob.phase === 'finalizing'
                      ? 'Saving past paper to library...'
                      : `${formatFileSizeMb(activeJob.uploadedBytes)} / ${formatFileSizeMb(activeJob.totalBytes)}${
                          activeJob.speedMbps > 0 ? ` · ${activeJob.speedMbps.toFixed(1)} MB/s` : ''
                        }`}
                  </span>
                  <span>{activeJob.percent}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#12243A]">
                  <div
                    className="h-full bg-[#28C7F7] transition-all duration-150"
                    style={{ width: `${activeJob.percent}%` }}
                  />
                </div>
              </div>
            )}

            {submitErr && (
              <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{submitErr}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {isUploading ? (
                <>
                  <button
                    type="button"
                    onClick={() => activeJobId && cancelUpload(activeJobId)}
                    className="rounded-lg border border-rose-500/40 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                  >
                    Cancel Upload
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModalOpen(false);
                      setActiveJobId(null);
                    }}
                    className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                  >
                    Upload in Background
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-4 py-2 text-xs font-semibold"
                  >
                    {t('cancel')}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                  >
                    <Upload className="h-4 w-4" />
                    <span>{pdfFile ? 'Upload Past Paper PDF' : 'Save Resource'}</span>
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
