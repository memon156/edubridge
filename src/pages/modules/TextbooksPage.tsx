import React, { useEffect, useMemo, useState } from 'react';
import { ExternalStudyResources } from '../../components/ExternalStudyResources';
import {
  AlertCircle,
  Bookmark,
  BookOpen,
  CheckCircle2,
  CopyPlus,
  Download,
  ExternalLink,
  Eye,
  FileText,
  HardDriveDownload,
  Layers,
  LogIn,
  Plus,
  Search,
  Trash2,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { PdfInlineViewer } from '../../components/PdfInlineViewer';
import { useEdu } from '../../context/EduContext';
import { useUploads } from '../../context/UploadContext';
import type { ClassLevel, MediumLanguage, SubjectId, TextbookRecord } from '../../types/edu';
import {
  cachePdfOffline,
  getPdfDeliveryUrl,
  getPdfDownloadUrl,
  isLowBandwidthMode,
  isPdfCachedOffline,
  isSameOriginPdfUrl,
  removePdfFromOfflineCache,
  setLowBandwidthMode,
} from '../../utils/offlineCache';
import { formatFileSizeMb, isValidPdfSelection } from '../../utils/uploadTextbookPdf';

export const TextbooksPage: React.FC = () => {
  const {
    t,
    language,
    profile,
    allSubjects,
    allTextbooks,
    allChapters,
    bookmarkedTextbookIds,
    toggleBookmarkTextbook,
    recordRecentOpened,
    addNote,
    pushNotification,
    authSession,
    signInWithGoogleAccount,
  } = useEdu();
  const isAdmin = authSession?.role === 'admin';
  const { uploads, startTextbookUpload, cancelUpload } = useUploads();

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedBookId = searchParams.get('book');
  const [classFilter, setClassFilter] = useState<'all' | ClassLevel>(requestedBookId ? 'all' : profile.classLevel || 'all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');
  const [langFilter, setLangFilter] = useState<'all' | MediumLanguage>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string>(requestedBookId || allTextbooks[0]?.id || 'tb-bio-9-stbb');
  const [showPdfPreview, setShowPdfPreview] = useState(Boolean(requestedBookId));
  const [chapterQuery, setChapterQuery] = useState('');
  const [savedToast, setSavedToast] = useState('');
  const [offlineNotice, setOfflineNotice] = useState('');
  const [lowBandwidth, setLowBandwidth] = useState<boolean>(() => isLowBandwidthMode());
  const [bookCachedOffline, setBookCachedOffline] = useState(false);
  const [cachingBook, setCachingBook] = useState(false);

  // Add PDF Book Modal State
  const [uploadOpen, setUploadOpen] = useState(false);
  const [upTargetBook, setUpTargetBook] = useState<TextbookRecord | null>(null);
  const [upTitle, setUpTitle] = useState('');
  const [upClass, setUpClass] = useState<ClassLevel>(profile.classLevel || '9');
  const [upSubject, setUpSubject] = useState<SubjectId>('biology');
  const [upLanguage, setUpLanguage] = useState<MediumLanguage>('English');
  const [upEdition, setUpEdition] = useState('Sindh Textbook Board');
  const [upDesc, setUpDesc] = useState('');
  const [upChaptersRaw, setUpChaptersRaw] = useState('');
  const [upFile, setUpFile] = useState<File | null>(null);
  const [upError, setUpError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  const activeJob = useMemo(
    () => (activeJobId ? uploads.find((u) => u.id === activeJobId) || null : null),
    [activeJobId, uploads]
  );
  const upSubmitting = activeJob?.phase === 'uploading' || activeJob?.phase === 'finalizing';

  useEffect(() => {
    if (!requestedBookId) return;
    const match = allTextbooks.find((tb) => tb.id === requestedBookId);
    if (match) {
      setClassFilter('all');
      setSubjectFilter('all');
      setLangFilter('all');
      setBookmarkedOnly(false);
      setSearch('');
      setSelectedId(match.id);
      if (match.pdfUrl) setShowPdfPreview(true);
      setSearchParams({}, { replace: true });
    }
  }, [requestedBookId, allTextbooks, setSearchParams]);

  useEffect(() => {
    if (!activeJob) return;
    if (activeJob.phase === 'completed') {
      setClassFilter('all');
      setSubjectFilter('all');
      setLangFilter('all');
      setBookmarkedOnly(false);
      setSearch('');
      if (activeJob.resultId) {
        setSelectedId(activeJob.resultId);
      }
      setShowPdfPreview(true);
      setUploadOpen(false);
      setActiveJobId(null);
      setSavedToast('Book uploaded');
      window.setTimeout(() => setSavedToast(''), 2500);
    } else if (activeJob.phase === 'error' || activeJob.phase === 'cancelled') {
      setUpError(activeJob.error || 'Unable to upload PDF book right now.');
    }
  }, [activeJob]);

  const modalSubjects = useMemo(
    () => allSubjects.filter((s) => s.classLevels.includes(upClass)),
    [allSubjects, upClass]
  );

  function openUploadModal(prefill?: TextbookRecord) {
    setUpError('');
    setActiveJobId(null);
    setUpFile(null);
    setUpTargetBook(prefill || null);
    if (prefill) {
      setUpTitle(prefill.title);
      setUpClass(prefill.classLevel);
      setUpSubject(prefill.subject);
      setUpLanguage(prefill.language);
      setUpEdition(prefill.edition || 'Sindh Textbook Board');
      setUpDesc(prefill.description || '');
      setUpChaptersRaw(prefill.chaptersList.join('\n'));
    } else {
      const defaultClass = classFilter !== 'all' ? classFilter : profile.classLevel || '9';
      setUpTitle('');
      setUpClass(defaultClass);
      setUpSubject(subjectFilter !== 'all' ? subjectFilter : 'biology');
      setUpLanguage(langFilter !== 'all' ? langFilter : 'English');
      setUpEdition('Sindh Textbook Board');
      setUpDesc('');
      setUpChaptersRaw('');
    }
    setUploadOpen(true);
  }

  function handleSelectPdfFile(file: File | null) {
    if (!file) return;
    const err = isValidPdfSelection(file);
    if (err) {
      setUpError(err);
      return;
    }
    setUpError('');
    setUpFile(file);
    if (!upTitle.trim()) {
      const cleanedName = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      if (cleanedName) setUpTitle(cleanedName);
    }
  }

  function handleCancelActiveUpload() {
    if (activeJobId) {
      cancelUpload(activeJobId);
    }
  }

  function handleSubmitBookUpload(e: React.FormEvent) {
    e.preventDefault();
    if (upSubmitting) return;
    if (!upTitle.trim()) {
      setUpError('Please enter a book title.');
      return;
    }
    if (!upFile) {
      setUpError('Please choose a PDF file from your device.');
      return;
    }

    setUpError('');
    const jobId = startTextbookUpload({
      file: upFile,
      token: authSession?.token,
      targetBookId: upTargetBook?.id,
      definitions: upTargetBook?.definitions,
      title: upTitle.trim(),
      titleUr: upTargetBook?.titleUr,
      classLevel: upClass,
      subject: upSubject,
      language: upLanguage,
      edition: upEdition.trim() || 'Uploaded PDF Book',
      description: upDesc.trim(),
      chaptersList: upChaptersRaw
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    });
    setActiveJobId(jobId);
  }

  const availableSubjects = useMemo(() => {
    if (classFilter === 'all') return allSubjects;
    return allSubjects.filter((s) => s.classLevels.includes(classFilter));
  }, [allSubjects, classFilter]);

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allTextbooks.filter((tb) => {
      if (bookmarkedOnly && !bookmarkedTextbookIds.includes(tb.id)) return false;
      if (classFilter !== 'all' && tb.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && tb.subject !== subjectFilter) return false;
      if (langFilter !== 'all' && tb.language !== langFilter) return false;
      if (q) {
        const hay = `${tb.title} ${tb.titleUr} ${tb.description} ${tb.chaptersList.join(' ')} ${
          tb.extractedSnippet || ''
        } ${tb.extractedText || ''} ${tb.definitions.map((d) => `${d.term} ${d.definition}`).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allTextbooks, bookmarkedOnly, bookmarkedTextbookIds, classFilter, subjectFilter, langFilter, search]);

  const activeBook: TextbookRecord | null = useMemo(
    () => filteredBooks.find((tb) => tb.id === selectedId) || filteredBooks[0] || null,
    [filteredBooks, selectedId]
  );

  useEffect(() => {
    let active = true;
    if (activeBook?.pdfUrl && isSameOriginPdfUrl(activeBook.pdfUrl)) {
      void isPdfCachedOffline(activeBook.pdfUrl).then((res) => {
        if (active) setBookCachedOffline(res);
      });
    } else {
      setBookCachedOffline(false);
    }
    return () => {
      active = false;
    };
  }, [activeBook?.pdfUrl]);

  async function handleToggleOfflineCache(book: TextbookRecord) {
    if (!book.pdfUrl || cachingBook) return;
    if (bookCachedOffline) {
      await removePdfFromOfflineCache(book.pdfUrl);
      setBookCachedOffline(false);
      setOfflineNotice('Removed offline copy.');
      window.setTimeout(() => setOfflineNotice(''), 2400);
      return;
    }
    setCachingBook(true);
    setOfflineNotice('Saving PDF for offline reading...');
    const res = await cachePdfOffline(book.pdfUrl);
    setCachingBook(false);
    if (res.ok) {
      setBookCachedOffline(true);
      setOfflineNotice('Saved for offline reading.');
      window.setTimeout(() => setOfflineNotice(''), 2600);
    } else {
      setOfflineNotice(res.error || 'Offline save failed.');
      window.setTimeout(() => setOfflineNotice(''), 3400);
    }
  }

  const matchingChapters = useMemo(() => {
    if (!activeBook) return [];
    const cq = chapterQuery.trim().toLowerCase();
    return activeBook.chaptersList.filter((ch) => !cq || ch.toLowerCase().includes(cq));
  }, [activeBook, chapterQuery]);

  const linkedSyllabusChapters = useMemo(() => {
    if (!activeBook) return [];
    return allChapters.filter(
      (c) => c.classLevel === activeBook.classLevel && c.subject === activeBook.subject
    );
  }, [activeBook, allChapters]);

  function handleSelectBook(tb: TextbookRecord) {
    setSelectedId(tb.id);
    setShowPdfPreview(tb.availability === 'uploaded-pdf' && Boolean(tb.pdfUrl));
    recordRecentOpened({
      id: tb.id,
      type: 'textbook',
      title: language === 'ur' ? tb.titleUr : tb.title,
      subtitle: `Class ${tb.classLevel} · ${tb.subject.toUpperCase()} · ${tb.language}`,
      route: '/app/textbooks',
    });
  }

  function handleSaveToNotes(tb: TextbookRecord) {
    const summaryText = [
      `# ${tb.title}`,
      `Edition: ${tb.edition} | Language: ${tb.language} | Board: ${tb.board}`,
      '',
      '## Chapters Covered',
      ...tb.chaptersList.map((c) => `- ${c}`),
      '',
      ...(tb.definitions.length > 0
        ? ['## Key Textbook Definitions', ...tb.definitions.map((d) => `- **${d.term}**: ${d.definition}`)]
        : []),
    ].join('\n');

    addNote({
      title: `${tb.title} — Study Guide`,
      subject: tb.subject,
      classLevel: tb.classLevel,
      chapter: tb.chaptersList[0] || 'Full Textbook Outline',
      folder: 'Textbooks',
      tags: ['STBB', `Class ${tb.classLevel}`, tb.language],
      content: summaryText,
    });
    pushNotification({
      title: 'Saved Textbook Outline to Notes',
      message: `${tb.title} definitions and chapter index saved to My Notes.`,
      category: 'system',
    });
    setSavedToast('Saved outline to My Notes');
    window.setTimeout(() => setSavedToast(''), 2200);
  }

  return (
    <div className="space-y-6">
      <ExternalStudyResources mode="books" />
      {/* Header & Filter Strip */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">{t('textbooks')}</h2>
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              Official Sindh Textbook Board (STBB) Jamshoro catalog for Class 9 (Science + Islamiat) and Class 10 (Science + Pakistan Studies). Full PDFs are marked explicitly where uploaded.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#A8B7CA]">
            <span className="tabular-nums">{filteredBooks.length} textbooks</span>
            <span>·</span>
            <button
              type="button"
              onClick={() => setBookmarkedOnly((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-3 py-2 font-semibold whitespace-nowrap shrink-0 ${
                bookmarkedOnly
                  ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]'
                  : 'border-slate-200 dark:border-[#1E3554]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span className="tabular-nums">Bookmarked ({bookmarkedTextbookIds.length})</span>
            </button>
            {isAdmin ? (
              <>
                <button
                  type="button"
                  onClick={() => openUploadModal()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add PDF Book</span>
                </button>
                <Link
                  to="/app/admin?tab=pdf-uploads&type=textbook"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-2 text-xs font-semibold text-sky-700 dark:text-[#28C7F7] hover:bg-sky-500/20 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Bulk PDF Queue</span>
                </Link>
              </>
            ) : (
              <Link
                to="/app/admin?tab=pdf-uploads&type=textbook"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-3.5 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Admin PDF Upload</span>
              </Link>
            )}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search textbook, chapter, or key definition..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
            />
          </div>

          <select
            value={classFilter}
            onChange={(e) => {
              const next = e.target.value as 'all' | ClassLevel;
              setClassFilter(next);
              if (next === '9' && subjectFilter === 'pakistan-studies') setSubjectFilter('all');
              if (next === '10' && subjectFilter === 'islamiat') setSubjectFilter('all');
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
          >
            <option value="all">{t('allClasses')}</option>
            <option value="9">{t('class9')}</option>
            <option value="10">{t('class10')}</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'all' | SubjectId)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
          >
            <option value="all">{t('allSubjects')}</option>
            {availableSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {language === 'ur' ? s.nameUr : s.name}
              </option>
            ))}
          </select>

          <select
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value as 'all' | MediumLanguage)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
          >
            <option value="all">All Languages / Mediums</option>
            <option value="English">English Medium</option>
            <option value="Urdu">Urdu Medium</option>
            <option value="Sindhi">Sindhi Medium</option>
          </select>
        </div>
      </div>

      {/* Main Split Reader Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Textbook List */}
        <div className="lg:col-span-4 space-y-2.5 max-h-[72vh] overflow-y-auto pe-1">
          {filteredBooks.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-[#1E3554] dark:bg-[#12243A]">
              No textbooks match your current filters.
            </div>
          ) : (
            filteredBooks.map((tb) => {
              const isSelected = activeBook?.id === tb.id;
              const isBookmarked = bookmarkedTextbookIds.includes(tb.id);
              return (
                <button
                  key={tb.id}
                  type="button"
                  onClick={() => handleSelectBook(tb)}
                  className={`w-full rounded-2xl border p-4 text-start transition-colors ${
                    isSelected
                      ? 'border-[#28C7F7] bg-sky-50 dark:bg-[#0D1B2D]'
                      : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-[#1E3554] dark:bg-[#12243A] dark:hover:bg-[#0D1B2D]/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[11px] font-semibold text-sky-700 dark:text-[#28C7F7]">
                      Class {tb.classLevel} · {tb.language} · {tb.subject.toUpperCase()}
                    </p>
                    {isBookmarked && <Bookmark className="h-3.5 w-3.5 shrink-0 text-[#28C7F7] fill-[#28C7F7]" />}
                  </div>
                  <h3 className="mt-1 font-display text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                    {language === 'ur' ? tb.titleUr : tb.title}
                  </h3>
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                    {tb.chaptersList.length} chapters ·{' '}
                    {tb.availability === 'uploaded-pdf'
                      ? tb.fileSizeBytes
                        ? `PDF · ${formatFileSizeMb(tb.fileSizeBytes)}${tb.pageCount ? ` · ${tb.pageCount}p` : ''}`
                        : `PDF Uploaded${tb.pageCount ? ` · ${tb.pageCount}p` : ''}`
                      : tb.availability === 'chapter-guide'
                      ? 'Chapter Syllabus Guide'
                      : t('notYetUploaded')}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Textbook Detail & Reader */}
        <div className="lg:col-span-8">
          {activeBook ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-[#1E3554] pb-4">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-sky-700 dark:text-[#28C7F7]">
                    {activeBook.board} · Class {activeBook.classLevel} · {activeBook.language} Medium · {activeBook.edition}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">
                    {language === 'ur' ? activeBook.titleUr : activeBook.title}
                  </h2>
                  <p className="mt-2 text-xs text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
                    {activeBook.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleBookmarkTextbook(activeBook.id)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      bookmarkedTextbookIds.includes(activeBook.id)
                        ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]'
                        : 'border-slate-200 dark:border-[#1E3554]'
                    }`}
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>{bookmarkedTextbookIds.includes(activeBook.id) ? t('bookmarked') : t('bookmark')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSaveToNotes(activeBook)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
                  >
                    <CopyPlus className="h-3.5 w-3.5" />
                    <span>{savedToast || 'Save Outline to Notes'}</span>
                  </button>
                </div>
              </div>

              {/* Honest PDF Availability & Low-Bandwidth Offline Bar */}
              {activeBook.availability === 'uploaded-pdf' && activeBook.pdfUrl ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span className="tabular-nums">
                        <strong>
                          Verified PDF Ready
                          {activeBook.fileSizeBytes ? ` (${formatFileSizeMb(activeBook.fileSizeBytes)})` : ''}
                          {activeBook.pageCount ? ` · ${activeBook.pageCount} pages` : ''}:
                        </strong>{' '}
                        {lowBandwidth ? 'Low-bandwidth 512 KB range streaming active.' : 'Read inline, cache offline, or download.'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = !lowBandwidth;
                          setLowBandwidth(next);
                          setLowBandwidthMode(next);
                        }}
                        className={`inline-flex min-h-[40px] items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 touch-manipulation ${
                          lowBandwidth
                            ? 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                            : 'border-slate-300 bg-white text-slate-700 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-slate-200'
                        }`}
                      >
                        <Wifi className="h-3.5 w-3.5" />
                        <span>{lowBandwidth ? 'Low-Bandwidth: On' : 'Low-Bandwidth'}</span>
                      </button>
                      {isSameOriginPdfUrl(activeBook.pdfUrl) && (
                        <button
                          type="button"
                          disabled={cachingBook}
                          onClick={() => handleToggleOfflineCache(activeBook)}
                          className={`inline-flex min-h-[40px] items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 touch-manipulation ${
                            bookCachedOffline
                              ? 'border-emerald-600/50 bg-emerald-500/20 text-emerald-900 dark:text-emerald-200'
                              : 'border-slate-300 bg-white text-slate-700 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-slate-200'
                          }`}
                        >
                          {bookCachedOffline ? <Trash2 className="h-3.5 w-3.5" /> : <HardDriveDownload className="h-3.5 w-3.5" />}
                          <span>
                            {cachingBook ? 'Caching...' : bookCachedOffline ? 'Saved Offline' : 'Save Offline'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowPdfPreview((v) => !v)}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-emerald-600/40 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:bg-[#0D1B2D] dark:text-emerald-300 whitespace-nowrap shrink-0 touch-manipulation"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>{showPdfPreview ? 'Hide PDF Reader' : 'Read PDF Inline'}</span>
                      </button>
                      <a
                        href={getPdfDeliveryUrl(activeBook.pdfUrl, lowBandwidth)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-slate-200 whitespace-nowrap shrink-0 touch-manipulation"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Full Tab</span>
                      </a>
                      <a
                        href={getPdfDownloadUrl(activeBook.pdfUrl)}
                        download={activeBook.fileName || undefined}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap shrink-0 touch-manipulation"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Download PDF</span>
                      </a>
                      {(activeBook.officialPortalUrl || activeBook.pdfUrl.startsWith('https://')) && (
                        <a
                          href={activeBook.officialPortalUrl || activeBook.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-slate-200 whitespace-nowrap shrink-0 touch-manipulation"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>STBB E-Books</span>
                        </a>
                      )}
                    </div>
                  </div>
                  {offlineNotice && (
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">{offlineNotice}</p>
                  )}
                  {activeBook.extractedSnippet && (
                    <p className="rounded-lg border border-emerald-500/20 bg-white/70 px-3 py-2 text-[11px] text-slate-700 dark:bg-[#0D1B2D]/70 dark:text-[#A8B7CA] line-clamp-3">
                      <strong className="text-emerald-800 dark:text-emerald-300">Indexed Text Preview:</strong>{' '}
                      {activeBook.extractedSnippet}
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      <strong>
                        {activeBook.availability === 'chapter-guide' ? 'STBB Syllabus Guide Active:' : t('notYetUploaded')}
                      </strong>{' '}
                      Full unit list and key definitions are ready below. Open the official STBB Jamshoro portal to read the published edition.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => openUploadModal(activeBook)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] whitespace-nowrap shrink-0"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Upload PDF</span>
                      </button>
                    )}
                    {(activeBook.officialPortalUrl || (activeBook.pdfUrl && activeBook.pdfUrl.startsWith('https://'))) && (
                      <a
                        href={activeBook.officialPortalUrl || activeBook.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold hover:bg-white/60 dark:hover:bg-[#0D1B2D] whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Official STBB Portal</span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              {showPdfPreview && activeBook.pdfUrl && (
                <PdfInlineViewer
                  url={getPdfDeliveryUrl(activeBook.pdfUrl, lowBandwidth)}
                  title={activeBook.title}
                  fileName={activeBook.fileName}
                  lowBandwidth={lowBandwidth}
                  heightClass="h-[65vh]"
                />
              )}

              {/* Search Inside Textbook Chapters */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[#28C7F7]" />
                    <span>Official Chapter Index ({activeBook.chaptersList.length})</span>
                  </h3>
                  <div className="relative w-64">
                    <Search className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="search"
                      value={chapterQuery}
                      onChange={(e) => setChapterQuery(e.target.value)}
                      placeholder="Filter chapters..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-8 pe-2.5 py-1 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    />
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {matchingChapters.map((ch, idx) => (
                    <div
                      key={`${ch}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-100">{ch}</span>
                      <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Linked Syllabus Modules & Key Definitions */}
              {activeBook.definitions.length > 0 && (
                <div className="space-y-2.5 border-t border-slate-200 dark:border-[#1E3554] pt-4">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-[#28C7F7]" />
                    <span>Key Textbook Definitions ({activeBook.definitions.length})</span>
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {activeBook.definitions.map((def) => (
                      <div
                        key={def.term}
                        className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                      >
                        <p className="font-bold text-sky-700 dark:text-[#28C7F7]">{def.term}</p>
                        <p className="mt-1 text-slate-600 dark:text-[#A8B7CA] leading-relaxed">{def.definition}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {linkedSyllabusChapters.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-[#1E3554] pt-4 text-xs">
                  <span className="text-slate-500 dark:text-[#A8B7CA]">
                    {linkedSyllabusChapters.length} interactive syllabus units linked in Learning Paths
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      to="/app/subjects"
                      className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 font-semibold hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
                    >
                      Open Learning Paths
                    </Link>
                    <Link
                      to="/app/tests"
                      className="rounded-lg bg-[#28C7F7] px-3 py-1.5 font-bold text-[#07111F] hover:bg-[#38BDF8]"
                    >
                      Practice Chapter Test
                    </Link>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500 dark:border-[#1E3554] dark:bg-[#12243A]">
              Select a Class 9 or Class 10 textbook to inspect chapters and study materials.
            </div>
          )}
        </div>
      </div>

      {/* Add PDF Book Modal */}
      {uploadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-pdf-book-title"
        >
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-[#1E3554] pb-3">
              <div>
                <h3 id="add-pdf-book-title" className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {upTargetBook ? 'Attach PDF to Textbook' : 'Add PDF Book to Library'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                  Upload large Class 9 &amp; 10 textbook PDFs up to 500 MB. Uploads keep running in the background if you switch pages.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                aria-label="Close modal"
                className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 dark:border-[#1E3554] dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitBookUpload} className="space-y-3.5">
              {!authSession && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                  <span>Sign in with Google first to publish uploaded PDF books to the cloud library.</span>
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
              {/* Drag & Drop / Device Picker */}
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
                <Upload className="h-6 w-6 text-[#28C7F7]" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  {upFile ? upFile.name : 'Choose a PDF file or drag and drop here'}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-[#A8B7CA] tabular-nums">
                  {upFile
                    ? `Selected size: ${formatFileSizeMb(upFile.size)} · Ready for chunked upload`
                    : 'PDF format only · Large textbooks supported (200 MB – 500 MB)'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={upSubmitting}
                  onChange={(e) => handleSelectPdfFile(e.target.files?.[0] || null)}
                  className="sr-only"
                />
              </label>

              {upTargetBook && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-800 dark:text-[#28C7F7]">
                  <span className="truncate">Attaching PDF directly to: {upTargetBook.title}</span>
                  <button
                    type="button"
                    disabled={upSubmitting}
                    onClick={() => setUpTargetBook(null)}
                    className="font-semibold underline shrink-0"
                  >
                    Add as separate book instead
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Book Title
                </label>
                <input
                  type="text"
                  required
                  value={upTitle}
                  disabled={upSubmitting}
                  onChange={(e) => setUpTitle(e.target.value)}
                  placeholder="e.g. Sindh Board Class 9 Biology Textbook"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Class</label>
                  <select
                    value={upClass}
                    disabled={upSubmitting}
                    onChange={(e) => {
                      const nextClass = e.target.value as ClassLevel;
                      setUpClass(nextClass);
                      const validForClass = allSubjects.filter((s) => s.classLevels.includes(nextClass));
                      if (validForClass.length > 0 && !validForClass.some((s) => s.id === upSubject)) {
                        setUpSubject(validForClass[0].id);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                  >
                    <option value="9">Class 9</option>
                    <option value="10">Class 10</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Subject
                  </label>
                  <select
                    value={upSubject}
                    disabled={upSubmitting}
                    onChange={(e) => setUpSubject(e.target.value as SubjectId)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                  >
                    {(modalSubjects.length > 0 ? modalSubjects : allSubjects).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Medium</label>
                  <select
                    value={upLanguage}
                    disabled={upSubmitting}
                    onChange={(e) => setUpLanguage(e.target.value as MediumLanguage)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                  >
                    <option value="English">English</option>
                    <option value="Urdu">Urdu</option>
                    <option value="Sindhi">Sindhi</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Edition / Board (Optional)
                  </label>
                  <input
                    type="text"
                    value={upEdition}
                    disabled={upSubmitting}
                    onChange={(e) => setUpEdition(e.target.value)}
                    placeholder="Sindh Textbook Board"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Short Description (Optional)
                  </label>
                  <input
                    type="text"
                    value={upDesc}
                    disabled={upSubmitting}
                    onChange={(e) => setUpDesc(e.target.value)}
                    placeholder="Complete textbook PDF for Class 9"
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Chapter Titles (Optional, one per line)
                </label>
                <textarea
                  rows={3}
                  value={upChaptersRaw}
                  disabled={upSubmitting}
                  onChange={(e) => setUpChaptersRaw(e.target.value)}
                  placeholder={'Chapter 1: Introduction to Biology\nChapter 2: Solving a Biological Problem'}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                />
              </div>

              {activeJob && upSubmitting && (
                <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                    <span>
                      {activeJob.phase === 'finalizing'
                        ? 'Finalizing textbook in library...'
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

              {upError && (
                <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{upError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                {upSubmitting ? (
                  <>
                    <button
                      type="button"
                      onClick={handleCancelActiveUpload}
                      className="rounded-lg border border-rose-500/40 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      Cancel Upload
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadOpen(false);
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
                      onClick={() => setUploadOpen(false)}
                      className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!upFile}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
                    >
                      <Upload className="h-4 w-4" />
                      <span>Upload Book</span>
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
