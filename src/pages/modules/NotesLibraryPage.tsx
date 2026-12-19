import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  Copy,
  CopyPlus,
  Download,
  Eye,
  FileText,
  Folder,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { LocalDiskStorageNote } from '../../components/LocalDiskStorageNote';
import { PdfInlineViewer } from '../../components/PdfInlineViewer';
import { SaveOfflineButton } from '../../components/SaveOfflineButton';
import { SyllabusBadge } from '../../components/SyllabusBadge';
import { useEdu } from '../../context/EduContext';
import { CURATED_STUDY_NOTES, type CuratedStudyNote } from '../../data/studyNotes';
import type { AdminStructuredNote, ClassLevel, StudentNote, SubjectId, UploadedNotePdf } from '../../types/edu';
import { getPdfDeliveryUrl, getPdfDownloadUrl } from '../../utils/offlineCache';
import { formatFileSizeMb } from '../../utils/uploadTextbookPdf';

function renderFormattedLine(text: string): React.ReactNode {
  const tokens = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-slate-700 dark:text-sky-200">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const FormattedStudyContent: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.split('\n');
  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={i} className="h-1.5" />;
        if (trimmed === '---') {
          return <hr key={i} className="my-3 border-slate-200 dark:border-[#1E3554]" />;
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h3
              key={i}
              className="font-display text-lg font-extrabold text-slate-900 dark:text-[#28C7F7] pt-1"
            >
              {trimmed.slice(2)}
            </h3>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h4
              key={i}
              className="font-display text-base font-bold text-slate-900 dark:text-white pt-3 pb-1 border-b border-slate-200 dark:border-[#1E3554]"
            >
              {trimmed.slice(3)}
            </h4>
          );
        }
        if (/^\d+\.\s/.test(trimmed)) {
          return (
            <p key={i} className="ps-3">
              {renderFormattedLine(trimmed)}
            </p>
          );
        }
        if (trimmed.startsWith('- ')) {
          const isNested = line.startsWith('  - ');
          return (
            <div key={i} className={`flex items-start gap-2 ${isNested ? 'ps-6' : 'ps-2'}`}>
              <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#28C7F7] shrink-0" />
              <span>{renderFormattedLine(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={i}>{renderFormattedLine(trimmed)}</p>;
      })}
    </div>
  );
};

export const NotesLibraryPage: React.FC = () => {
  const {
    t,
    notes,
    adminNotes,
    uploadedNotes,
    allSubjects,
    bookmarkedNoteIds,
    toggleBookmarkNote,
    recordRecentOpened,
    addNote,
    updateNote,
    deleteNote,
    authSession,
    pushNotification,
    lowBandwidth,
    setLowBandwidth,
  } = useEdu();
  const isAdmin = authSession?.role === 'admin';
  const [searchParams] = useSearchParams();
  const requestedNoteId = searchParams.get('note');

  const [selectedId, setSelectedId] = useState<string | null>(
    requestedNoteId || CURATED_STUDY_NOTES[0]?.id || adminNotes[0]?.id || uploadedNotes[0]?.id || notes[0]?.id || null
  );
  const [sourceFilter, setSourceFilter] = useState<'all' | 'board' | 'personal' | 'bookmarks'>('all');
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState<'all' | ClassLevel>('all');
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectId>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [showPdfEmbed, setShowPdfEmbed] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState<SubjectId>('biology');
  const [classLevel, setClassLevel] = useState<ClassLevel>('10');
  const [chapter, setChapter] = useState('');
  const [folder, setFolder] = useState('Board Revision');
  const [tagsText, setTagsText] = useState('');
  const [content, setContent] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const selectedCurated: CuratedStudyNote | null = useMemo(
    () => CURATED_STUDY_NOTES.find((n) => n.id === selectedId) || null,
    [selectedId]
  );

  const selectedStructured: AdminStructuredNote | null = useMemo(
    () => adminNotes.find((n) => n.id === selectedId) || null,
    [adminNotes, selectedId]
  );

  const selectedUploadedPdf: UploadedNotePdf | null = useMemo(
    () => uploadedNotes.find((n) => n.id === selectedId) || null,
    [uploadedNotes, selectedId]
  );

  const selectedNote: StudentNote | null = useMemo(
    () => notes.find((n) => n.id === selectedId) || null,
    [notes, selectedId]
  );

  useEffect(() => {
    if (requestedNoteId) {
      setSelectedId(requestedNoteId);
    }
  }, [requestedNoteId]);

  useEffect(() => {
    setAiSummary('');
    setShowPdfEmbed(Boolean(selectedUploadedPdf) && !lowBandwidth);
    if (selectedNote) {
      setTitle(selectedNote.title);
      setSubject(selectedNote.subject);
      setClassLevel(selectedNote.classLevel);
      setChapter(selectedNote.chapter);
      setFolder(selectedNote.folder);
      setTagsText(selectedNote.tags.join(', '));
      setContent(selectedNote.content);
    } else if (selectedCurated) {
      setTitle(selectedCurated.title);
      setSubject(selectedCurated.subject);
      setClassLevel(selectedCurated.classLevel);
      setChapter(selectedCurated.chapter);
      setFolder(selectedCurated.folder);
      setTagsText(selectedCurated.tags.join(', '));
      setContent(selectedCurated.content);
    } else if (selectedUploadedPdf) {
      setTitle(selectedUploadedPdf.title);
      setSubject(selectedUploadedPdf.subject);
      setClassLevel(selectedUploadedPdf.classLevel);
      setChapter(selectedUploadedPdf.chapter);
      setFolder('Uploaded Notes PDF');
      setTagsText(`${selectedUploadedPdf.board}, ${selectedUploadedPdf.year}, ${selectedUploadedPdf.language}`);
      setContent(selectedUploadedPdf.extractedText || selectedUploadedPdf.extractedSnippet || selectedUploadedPdf.description);
    } else if (selectedStructured) {
      setTitle(selectedStructured.title);
      setSubject(selectedStructured.subject);
      setClassLevel(selectedStructured.classLevel);
      setChapter(selectedStructured.chapter);
      setFolder('Sindh Board Structured');
      setTagsText(selectedStructured.language);
      setContent(selectedStructured.explanations || selectedStructured.overview);
    }
  }, [selectedNote, selectedCurated, selectedUploadedPdf, selectedStructured, lowBandwidth]);

  // Autosave existing selected personal note smoothly
  useEffect(() => {
    if (!selectedNote) return;
    const timer = window.setTimeout(() => {
      const tags = tagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (
        title !== selectedNote.title ||
        content !== selectedNote.content ||
        subject !== selectedNote.subject ||
        classLevel !== selectedNote.classLevel ||
        chapter !== selectedNote.chapter ||
        folder !== selectedNote.folder ||
        tags.join(',') !== selectedNote.tags.join(',')
      ) {
        updateNote(selectedNote.id, { title, subject, classLevel, chapter, folder, tags, content });
        setSavedNotice('Autosaved');
        window.setTimeout(() => setSavedNotice(''), 1400);
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [title, content, subject, classLevel, chapter, folder, tagsText, selectedNote, updateNote]);

  const folders = useMemo(
    () =>
      Array.from(
        new Set([
          ...CURATED_STUDY_NOTES.map((n) => n.folder),
          ...notes.map((n) => n.folder || 'General'),
        ])
      ),
    [notes]
  );

  const filteredCurated = useMemo(() => {
    if (sourceFilter === 'personal') return [];
    const q = search.trim().toLowerCase();
    return CURATED_STUDY_NOTES.filter((n) => {
      if (sourceFilter === 'bookmarks' && !bookmarkedNoteIds.includes(n.id)) return false;
      if (classFilter !== 'all' && n.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && n.subject !== subjectFilter) return false;
      if (folderFilter !== 'all' && n.folder !== folderFilter) return false;
      if (q && !`${n.title} ${n.content} ${n.chapter} ${n.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [sourceFilter, bookmarkedNoteIds, search, classFilter, subjectFilter, folderFilter]);

  const filteredStructured = useMemo(() => {
    if (sourceFilter === 'personal') return [];
    const q = search.trim().toLowerCase();
    return adminNotes.filter((n) => {
      if (sourceFilter === 'bookmarks' && !bookmarkedNoteIds.includes(n.id)) return false;
      if (classFilter !== 'all' && n.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && n.subject !== subjectFilter) return false;
      if (q && !`${n.title} ${n.overview} ${n.chapter} ${n.explanations}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [adminNotes, sourceFilter, bookmarkedNoteIds, search, classFilter, subjectFilter]);

  const filteredUploadedNotes = useMemo(() => {
    if (sourceFilter === 'personal') return [];
    const q = search.trim().toLowerCase();
    return uploadedNotes.filter((n) => {
      if (sourceFilter === 'bookmarks' && !bookmarkedNoteIds.includes(n.id)) return false;
      if (classFilter !== 'all' && n.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && n.subject !== subjectFilter) return false;
      if (q) {
        const hay = `${n.title} ${n.chapter} ${n.board} ${n.year} ${n.description} ${n.extractedSnippet || ''} ${
          n.extractedText || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [uploadedNotes, sourceFilter, bookmarkedNoteIds, classFilter, subjectFilter, search]);

  const filteredPersonal = useMemo(() => {
    if (sourceFilter === 'board') return [];
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (sourceFilter === 'bookmarks' && !bookmarkedNoteIds.includes(n.id)) return false;
      if (classFilter !== 'all' && n.classLevel !== classFilter) return false;
      if (subjectFilter !== 'all' && n.subject !== subjectFilter) return false;
      if (folderFilter !== 'all' && n.folder !== folderFilter) return false;
      if (q && !`${n.title} ${n.content} ${n.chapter} ${n.tags.join(' ')}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [sourceFilter, bookmarkedNoteIds, notes, search, classFilter, subjectFilter, folderFilter]);

  function selectNoteAndTrack(id: string, titleStr: string, subtitleStr: string) {
    setSelectedId(id);
    recordRecentOpened({
      id,
      type: 'note',
      title: titleStr,
      subtitle: subtitleStr,
      route: `/app/notes?note=${encodeURIComponent(id)}`,
    });
  }

  async function handleCopyContent(id: string, textToCopy: string) {
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setSavedNotice('Select text to copy manually');
    }
  }

  function handleCreateNew() {
    addNote({
      title: 'Untitled Study Note',
      subject: 'biology',
      classLevel: '9',
      chapter: 'Chapter 1',
      folder: 'Board Revision',
      tags: ['Revision'],
      content: '',
    });
    setSourceFilter('all');
    setSavedNotice('Created new note');
  }

  function handleCopyCuratedToMyNotes(curated: CuratedStudyNote) {
    addNote({
      title: `${curated.title} (My Copy)`,
      subject: curated.subject,
      classLevel: curated.classLevel,
      chapter: curated.chapter,
      folder: 'Board Revision',
      tags: [...curated.tags, 'Custom Copy'],
      content: curated.content,
    });
    pushNotification({
      title: 'Saved to My Notes',
      message: `${curated.chapter} was copied into your editable Notes.`,
      category: 'system',
    });
    setSavedNotice('Copied to My Notes');
    window.setTimeout(() => setSavedNotice(''), 2000);
  }

  function handleCopyUploadedNoteToMyNotes(uNote: UploadedNotePdf) {
    addNote({
      title: `${uNote.title} (My Copy)`,
      subject: uNote.subject,
      classLevel: uNote.classLevel,
      chapter: uNote.chapter,
      folder: 'Board Revision',
      tags: [uNote.board, String(uNote.year), 'PDF Note Copy'],
      content: uNote.extractedText || uNote.extractedSnippet || uNote.description,
    });
    pushNotification({
      title: 'Saved to My Notes',
      message: `${uNote.title} extracted text was copied into your editable Notes.`,
      category: 'system',
    });
    setSavedNotice('Copied to My Notes');
    window.setTimeout(() => setSavedNotice(''), 2000);
  }

  function handleSaveNewOrCurrent(e: React.FormEvent) {
    e.preventDefault();
    const tags = tagsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (selectedNote) {
      updateNote(selectedNote.id, { title, subject, classLevel, chapter, folder, tags, content });
    } else {
      addNote({ title: title || 'Untitled Note', subject, classLevel, chapter, folder, tags, content });
    }
    setSavedNotice('Saved');
    window.setTimeout(() => setSavedNotice(''), 1500);
  }

  function exportAllNotes() {
    const text = [
      ...CURATED_STUDY_NOTES.map(
        (n) =>
          `# ${n.title}\nClass ${n.classLevel} | ${n.subject.toUpperCase()} | ${n.chapter} | ${n.sourceLabel}\n\n${n.content}\n\n---\n`
      ),
      ...notes.map(
        (n: StudentNote) =>
          `# ${n.title}\nClass ${n.classLevel} | ${n.subject.toUpperCase()} | ${n.chapter} | Folder: ${n.folder}\nTags: ${n.tags.join(', ')}\n\n${n.content}\n\n---\n`
      ),
    ].join('\n');
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'edubridge-study-notes.md';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function summarizeWithAi() {
    const targetContent = selectedCurated
      ? selectedCurated.content
      : selectedUploadedPdf
      ? selectedUploadedPdf.extractedText || selectedUploadedPdf.extractedSnippet || selectedUploadedPdf.description
      : content;
    const targetTitle = selectedCurated
      ? selectedCurated.title
      : selectedUploadedPdf
      ? selectedUploadedPdf.title
      : title;
    const targetSubject = selectedCurated
      ? selectedCurated.subject
      : selectedUploadedPdf
      ? selectedUploadedPdf.subject
      : subject;
    const targetClass = selectedCurated
      ? selectedCurated.classLevel
      : selectedUploadedPdf
      ? selectedUploadedPdf.classLevel
      : classLevel;
    if (!targetContent.trim()) return;
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/summarize-note', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: targetTitle,
          subject: targetSubject,
          classLevel: targetClass,
          content: targetContent,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setAiSummary(
        data.summary ||
          data.error ||
          `Quick Summary: ${targetContent.split('\n').slice(0, 3).join(' ')}`
      );
    } catch {
      setAiSummary('Offline summary preview: ' + targetContent.slice(0, 220));
    }
    setAiLoading(false);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Notes Sidebar */}
      <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3 no-print">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">{t('notes')}</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={exportAllNotes}
              className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              title={t('exportNotes')}
            >
              <Download className="h-4 w-4" />
            </button>
            <Link
              to="/app/admin?tab=pdf-uploads&type=notes"
              className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-700 dark:text-[#28C7F7] hover:bg-sky-500/20"
              title={isAdmin ? 'Upload Notes PDF via Background Queue' : 'Unlock Admin Console to upload Notes PDFs'}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{isAdmin ? 'Upload PDF' : 'Admin PDF'}</span>
            </Link>
            <button
              type="button"
              onClick={handleCreateNew}
              className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('createNote')}</span>
            </button>
          </div>
        </div>

        {/* Source filter tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-[#0D1B2D]">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'board', label: `Board (${CURATED_STUDY_NOTES.length + adminNotes.length + uploadedNotes.length})` },
              { id: 'personal', label: `My (${notes.length})` },
              { id: 'bookmarks', label: `Saved (${bookmarkedNoteIds.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSourceFilter(tab.id)}
              className={`min-h-[44px] sm:min-h-0 rounded-md px-2 py-2 sm:py-1 text-xs sm:text-[11px] font-semibold transition-colors whitespace-nowrap truncate ${
                sourceFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]'
                  : 'text-slate-600 dark:text-[#A8B7CA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes, formulas & tags..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-8 pe-3 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as 'all' | ClassLevel)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">{t('allClasses')}</option>
            <option value="9">Class 9</option>
            <option value="10">Class 10</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'all' | SubjectId)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">{t('allSubjects')}</option>
            {allSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">All Folders</option>
            {folders.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2 max-h-[58vh] overflow-y-auto pe-0.5">
          {filteredStructured.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 px-1">
                12-Part Structured Chapter Notes
              </p>
              {filteredStructured.map((sn) => (
                <button
                  key={sn.id}
                  type="button"
                  onClick={() => selectNoteAndTrack(sn.id, sn.title, `Class ${sn.classLevel} · ${sn.subject.toUpperCase()} · ${sn.chapter}`)}
                  className={`w-full rounded-xl border p-3 text-start transition-colors ${
                    selectedId === sn.id
                      ? 'border-[#28C7F7] bg-sky-50 dark:bg-[#0D1B2D]'
                      : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-xs text-slate-900 dark:text-white line-clamp-2">{sn.title}</p>
                    <Bookmark className={`h-3.5 w-3.5 shrink-0 ${bookmarkedNoteIds.includes(sn.id) ? 'text-[#28C7F7] fill-[#28C7F7]' : 'text-slate-400'}`} />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 truncate">
                    Class {sn.classLevel} · {sn.subject.toUpperCase()} · {sn.chapter}
                  </p>
                </button>
              ))}
            </div>
          )}

          {filteredCurated.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-sky-600 dark:text-[#28C7F7] px-1">
                Sindh Board Resource Notes &amp; PDFs
              </p>
              {filteredCurated.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => selectNoteAndTrack(n.id, n.title, `Class ${n.classLevel} · ${n.subject.toUpperCase()} · ${n.chapter}`)}
                  className={`w-full rounded-xl border p-3 text-start transition-colors ${
                    selectedId === n.id
                      ? 'border-[#28C7F7] bg-sky-50 dark:bg-[#0D1B2D]'
                      : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-xs text-slate-900 dark:text-white line-clamp-2">{n.title}</p>
                    <span className="shrink-0 text-[10px] font-bold text-sky-700 dark:text-[#28C7F7]">
                      {n.pdfUrl ? `PDF · ${n.pageCount}p` : `Notes · ${n.pageCount}p`}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 truncate">
                    Class {n.classLevel} · {n.subject.toUpperCase()} · {n.chapter}
                  </p>
                </button>
              ))}
            </div>
          )}

          {filteredUploadedNotes.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#28C7F7] px-1">
                Uploaded Board Notes PDFs
              </p>
              {filteredUploadedNotes.map((un) => (
                <button
                  key={un.id}
                  type="button"
                  onClick={() =>
                    selectNoteAndTrack(
                      un.id,
                      un.title,
                      `Class ${un.classLevel} · ${un.subject.toUpperCase()} · ${un.year}`
                    )
                  }
                  className={`w-full rounded-xl border p-3 text-start transition-colors ${
                    selectedId === un.id
                      ? 'border-[#28C7F7] bg-sky-50 dark:bg-[#0D1B2D]'
                      : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-xs text-slate-900 dark:text-white line-clamp-2">{un.title}</p>
                    <span className="shrink-0 text-[10px] font-bold text-sky-700 dark:text-[#28C7F7] tabular-nums">
                      PDF{un.pageCount ? ` · ${un.pageCount}p` : ''}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 truncate">
                    Class {un.classLevel} · {un.subject.toUpperCase()} · {un.chapter} ({un.year})
                  </p>
                </button>
              ))}
            </div>
          )}

          {filteredPersonal.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A8B7CA] px-1">
                My Personal Notes
              </p>
              {filteredPersonal.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => selectNoteAndTrack(n.id, n.title, `Class ${n.classLevel} · ${n.subject.toUpperCase()} · ${n.folder}`)}
                  className={`w-full rounded-xl border p-3 text-start transition-colors ${
                    selectedId === n.id
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40'
                      : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-xs text-slate-900 dark:text-white truncate">{n.title}</p>
                    {bookmarkedNoteIds.includes(n.id) && <Bookmark className="h-3.5 w-3.5 shrink-0 text-[#28C7F7] fill-[#28C7F7]" />}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 truncate">
                    Class {n.classLevel} · {n.subject.toUpperCase()} · {n.folder}
                  </p>
                </button>
              ))}
            </div>
          )}

          {filteredStructured.length === 0 &&
            filteredCurated.length === 0 &&
            filteredUploadedNotes.length === 0 &&
            filteredPersonal.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">No matching notes found.</p>
            )}
        </div>
      </div>

      {/* Right Workspace Panel */}
      {selectedStructured ? (
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#1E3554] pb-3">
            <div>
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Sindh Board Structured Chapter Note · {selectedStructured.language} · Status: {selectedStructured.contentStatus}
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white">{selectedStructured.title}</h2>
              <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                Class {selectedStructured.classLevel} · {selectedStructured.subject.toUpperCase()} · {selectedStructured.chapter}
              </p>
              <div className="mt-2">
                <SyllabusBadge
                  showDetails
                  itemType="note"
                  itemId={selectedStructured.id}
                  title={selectedStructured.title}
                  board="Sindh Board"
                  classLevel={selectedStructured.classLevel}
                  subject={selectedStructured.subject}
                  sourceHint="Admin Structured Note"
                  contentStatus={selectedStructured.contentStatus}
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <SaveOfflineButton
                id={`note:${selectedStructured.id}`}
                kind="note"
                title={selectedStructured.title}
                subject={selectedStructured.subject}
                classLevel={selectedStructured.classLevel}
                board="Sindh Board"
                summary={selectedStructured.overview}
                content={`${selectedStructured.title}\n\n${selectedStructured.overview}\n\n${selectedStructured.explanations}\n\nQuick Revision:\n${selectedStructured.quickRevisionSheet}`}
                route={`/app/notes?note=${encodeURIComponent(selectedStructured.id)}`}
              />
              <button
                type="button"
                onClick={() => toggleBookmarkNote(selectedStructured.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  bookmarkedNoteIds.includes(selectedStructured.id)
                    ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                <span>{bookmarkedNoteIds.includes(selectedStructured.id) ? t('bookmarked') : t('bookmark')}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  handleCopyContent(
                    selectedStructured.id,
                    `${selectedStructured.title}\n\n${selectedStructured.overview}\n\n${selectedStructured.explanations}\n\nQuick Revision:\n${selectedStructured.quickRevisionSheet}`
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
              >
                {copiedId === selectedStructured.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedId === selectedStructured.id ? t('copied') : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>

          <div className="space-y-4 max-h-[68vh] overflow-y-auto pe-1 text-xs leading-relaxed">
            {selectedStructured.overview && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">1. Chapter Overview</p>
                <p className="text-slate-700 dark:text-slate-200 whitespace-pre-line">{selectedStructured.overview}</p>
              </div>
            )}
            {selectedStructured.keyConcepts.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">2. Key Concepts</p>
                <ul className="list-disc ps-4 space-y-1 text-slate-700 dark:text-slate-200">
                  {selectedStructured.keyConcepts.map((kc, idx) => <li key={idx}>{kc}</li>)}
                </ul>
              </div>
            )}
            {selectedStructured.definitions.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">3. Important Definitions</p>
                <div className="space-y-1.5">
                  {selectedStructured.definitions.map((d, idx) => (
                    <p key={idx}><strong className="text-slate-900 dark:text-white">{d.term}:</strong> {d.meaning}</p>
                  ))}
                </div>
              </div>
            )}
            {selectedStructured.explanations && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">4. Detailed Explanations</p>
                <FormattedStudyContent content={selectedStructured.explanations} />
              </div>
            )}
            {selectedStructured.formulas.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">5. Formulas &amp; Equations</p>
                <ul className="space-y-1 font-mono text-slate-800 dark:text-sky-200">
                  {selectedStructured.formulas.map((f, idx) => <li key={idx}>{f}</li>)}
                </ul>
              </div>
            )}
            {selectedStructured.solvedExamples && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">6. Solved Examples</p>
                <p className="whitespace-pre-line">{selectedStructured.solvedExamples}</p>
              </div>
            )}
            {selectedStructured.shortQuestions.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">7. Short Questions (Section B)</p>
                <div className="space-y-2">
                  {selectedStructured.shortQuestions.map((sq, idx) => (
                    <div key={idx}>
                      <p className="font-bold text-slate-900 dark:text-white">Q: {sq.q}</p>
                      <p className="text-slate-600 dark:text-slate-300">Ans: {sq.a}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {selectedStructured.longQuestions.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">8. Long Questions (Section C)</p>
                <div className="space-y-2">
                  {selectedStructured.longQuestions.map((lq, idx) => (
                    <div key={idx}>
                      <p className="font-bold text-slate-900 dark:text-white">Q: {lq.q}</p>
                      <p className="text-slate-600 dark:text-slate-300 whitespace-pre-line">Ans: {lq.a}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {selectedStructured.mcqsSummary.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">9. High-Yield MCQ Pointers</p>
                <ul className="list-disc ps-4 space-y-1">{selectedStructured.mcqsSummary.map((m, i) => <li key={i}>{m}</li>)}</ul>
              </div>
            )}
            {selectedStructured.diagramsToPractice.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                <p className="font-bold text-sky-700 dark:text-[#28C7F7] mb-1">10. Diagrams to Practice</p>
                <ul className="list-disc ps-4 space-y-1">{selectedStructured.diagramsToPractice.map((d, i) => <li key={i}>{d}</li>)}</ul>
              </div>
            )}
            {selectedStructured.commonMistakes.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                <p className="font-bold text-amber-800 dark:text-amber-300 mb-1">11. Common Board Exam Mistakes</p>
                <ul className="list-disc ps-4 space-y-1">{selectedStructured.commonMistakes.map((cm, i) => <li key={i}>{cm}</li>)}</ul>
              </div>
            )}
            {selectedStructured.quickRevisionSheet && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <p className="font-bold text-emerald-800 dark:text-emerald-300 mb-1">12. Quick Revision Sheet</p>
                <p className="whitespace-pre-line">{selectedStructured.quickRevisionSheet}</p>
              </div>
            )}
          </div>
        </div>
      ) : selectedCurated ? (
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-sky-700 dark:text-[#28C7F7] font-semibold">
              <FileText className="h-4 w-4" />
              <span>{selectedCurated.sourceLabel}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <SaveOfflineButton
                id={`note:${selectedCurated.id}`}
                kind="note"
                title={selectedCurated.title}
                subject={selectedCurated.subject}
                classLevel={selectedCurated.classLevel}
                board="Sindh Board"
                summary={selectedCurated.quickSummary}
                content={selectedCurated.content}
                sourceUrl={selectedCurated.pdfUrl}
                fileName={selectedCurated.fileName}
                route={`/app/notes?note=${encodeURIComponent(selectedCurated.id)}`}
              />
              <button
                type="button"
                onClick={() => toggleBookmarkNote(selectedCurated.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  bookmarkedNoteIds.includes(selectedCurated.id)
                    ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                <span>{bookmarkedNoteIds.includes(selectedCurated.id) ? t('bookmarked') : t('bookmark')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleCopyContent(selectedCurated.id, selectedCurated.content)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
              >
                {copiedId === selectedCurated.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedId === selectedCurated.id ? t('copied') : 'Copy'}</span>
              </button>

              {selectedCurated.pdfUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowPdfEmbed((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      showPdfEmbed
                        ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {showPdfEmbed ? <BookOpen className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    <span>{showPdfEmbed ? 'Show Study Notes' : 'View Original PDF'}</span>
                  </button>

                  <a
                    href={selectedCurated.pdfUrl}
                    download={selectedCurated.fileName}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download PDF</span>
                  </a>
                </>
              )}

              <button
                type="button"
                onClick={() => handleCopyCuratedToMyNotes(selectedCurated)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
              >
                <CopyPlus className="h-3.5 w-3.5" />
                <span>Copy to My Notes</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>

              <button
                type="button"
                disabled={aiLoading}
                onClick={summarizeWithAi}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{aiLoading ? 'Summarizing...' : t('aiSummarize')}</span>
              </button>
            </div>
          </div>

          <div className="border-b border-slate-200 dark:border-[#1E3554] pb-3">
            <p className="text-xs font-medium text-slate-500 dark:text-[#A8B7CA]">
              Class {selectedCurated.classLevel} · {selectedCurated.subject.toUpperCase()} · {selectedCurated.chapter}
            </p>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
              {selectedCurated.title}
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#A8B7CA]">{selectedCurated.quickSummary}</p>
            <div className="mt-2">
              <SyllabusBadge
                showDetails
                itemType="note"
                itemId={selectedCurated.id}
                title={selectedCurated.title}
                board="Sindh Board"
                classLevel={selectedCurated.classLevel}
                subject={selectedCurated.subject}
                yearHint={selectedCurated.sourceLabel}
                sourceHint={selectedCurated.sourceLabel}
              />
            </div>
          </div>

          {aiSummary && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-50/50 p-4 text-xs whitespace-pre-line dark:bg-indigo-950/30">
              <p className="font-bold text-indigo-700 dark:text-indigo-300 mb-1">AI Revision Summary</p>
              {aiSummary}
            </div>
          )}

          {showPdfEmbed && selectedCurated.pdfUrl ? (
            <PdfInlineViewer
              url={selectedCurated.pdfUrl}
              title={selectedCurated.title}
              lowBandwidth={lowBandwidth}
              heightClass="h-[68vh]"
              saveOfflineMeta={{
                id: `note:${selectedCurated.id}`,
                kind: 'note',
                subject: selectedCurated.subject,
                classLevel: selectedCurated.classLevel,
                board: 'Sindh Board',
                summary: selectedCurated.chapter,
                content: selectedCurated.content,
                route: `/app/notes?note=${encodeURIComponent(selectedCurated.id)}`,
              }}
            />
          ) : (
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-5 dark:border-[#1E3554] dark:bg-[#0D1B2D] max-h-[68vh] overflow-y-auto">
              <FormattedStudyContent content={selectedCurated.content} />
            </div>
          )}
        </div>
      ) : selectedUploadedPdf ? (
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-sky-700 dark:text-[#28C7F7] font-semibold">
              <FileText className="h-4 w-4" />
              <span>
                {selectedUploadedPdf.board} · {selectedUploadedPdf.year} · {selectedUploadedPdf.language}
                {selectedUploadedPdf.pageCount ? ` · ${selectedUploadedPdf.pageCount} pages` : ''}
                {selectedUploadedPdf.fileSizeBytes ? ` · ${formatFileSizeMb(selectedUploadedPdf.fileSizeBytes)}` : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <SaveOfflineButton
                id={`note:${selectedUploadedPdf.id}`}
                kind="note"
                title={selectedUploadedPdf.title}
                subject={selectedUploadedPdf.subject}
                classLevel={selectedUploadedPdf.classLevel}
                board={selectedUploadedPdf.board}
                summary={selectedUploadedPdf.description}
                content={selectedUploadedPdf.extractedText || selectedUploadedPdf.extractedSnippet || selectedUploadedPdf.description}
                sourceUrl={selectedUploadedPdf.pdfUrl}
                fileName={selectedUploadedPdf.fileName}
                route={`/app/notes?note=${encodeURIComponent(selectedUploadedPdf.id)}`}
              />
              <LocalDiskStorageNote url={selectedUploadedPdf.pdfUrl} />
              <button
                type="button"
                onClick={() => toggleBookmarkNote(selectedUploadedPdf.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  bookmarkedNoteIds.includes(selectedUploadedPdf.id)
                    ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                <span>{bookmarkedNoteIds.includes(selectedUploadedPdf.id) ? t('bookmarked') : t('bookmark')}</span>
              </button>

              <button
                type="button"
                onClick={() => setLowBandwidth(!lowBandwidth)}
                className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  lowBandwidth
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Wifi className="h-3.5 w-3.5" />
                <span>{lowBandwidth ? t('lowBandwidthOn') : t('lowBandwidthOff')}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPdfEmbed((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  showPdfEmbed
                    ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {showPdfEmbed ? <BookOpen className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                <span>{showPdfEmbed ? 'Show Extracted Text' : 'View PDF Inline'}</span>
              </button>

              <a
                href={getPdfDownloadUrl(selectedUploadedPdf.pdfUrl)}
                download={selectedUploadedPdf.fileName}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] touch-manipulation"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PDF</span>
              </a>

              <button
                type="button"
                onClick={() => handleCopyUploadedNoteToMyNotes(selectedUploadedPdf)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
              >
                <CopyPlus className="h-3.5 w-3.5" />
                <span>Copy to My Notes</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>

              <button
                type="button"
                disabled={aiLoading}
                onClick={summarizeWithAi}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{aiLoading ? 'Summarizing...' : t('aiSummarize')}</span>
              </button>
            </div>
          </div>

          <div className="border-b border-slate-200 dark:border-[#1E3554] pb-3">
            <p className="text-xs font-medium text-slate-500 dark:text-[#A8B7CA]">
              Class {selectedUploadedPdf.classLevel} · {selectedUploadedPdf.subject.toUpperCase()} · {selectedUploadedPdf.chapter}
            </p>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
              {selectedUploadedPdf.title}
            </h2>
            <div className="mt-2">
              <SyllabusBadge
                showDetails
                itemType="note"
                itemId={selectedUploadedPdf.id}
                title={selectedUploadedPdf.title}
                board={selectedUploadedPdf.board}
                classLevel={selectedUploadedPdf.classLevel}
                subject={selectedUploadedPdf.subject}
                yearHint={selectedUploadedPdf.year}
                sourceHint={selectedUploadedPdf.board}
                contentStatus={selectedUploadedPdf.contentStatus}
              />
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-[#A8B7CA]">{selectedUploadedPdf.description}</p>
          </div>

          {aiSummary && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-50/50 p-4 text-xs whitespace-pre-line dark:bg-indigo-950/30">
              <p className="font-bold text-indigo-700 dark:text-indigo-300 mb-1">AI Revision Summary</p>
              {aiSummary}
            </div>
          )}

          {showPdfEmbed ? (
            <PdfInlineViewer
              url={getPdfDeliveryUrl(selectedUploadedPdf.pdfUrl, lowBandwidth)}
              title={selectedUploadedPdf.title}
              fileName={selectedUploadedPdf.fileName}
              lowBandwidth={lowBandwidth}
              heightClass="h-[68vh]"
              saveOfflineMeta={{
                id: `note:${selectedUploadedPdf.id}`,
                kind: 'note',
                subject: selectedUploadedPdf.subject,
                classLevel: selectedUploadedPdf.classLevel,
                board: selectedUploadedPdf.board || 'Sindh Board',
                summary: selectedUploadedPdf.description,
                content:
                  selectedUploadedPdf.extractedText ||
                  selectedUploadedPdf.extractedSnippet ||
                  selectedUploadedPdf.description,
                route: `/app/notes?note=${encodeURIComponent(selectedUploadedPdf.id)}`,
              }}
            />
          ) : (
            <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-5 dark:border-[#1E3554] dark:bg-[#0D1B2D] max-h-[68vh] overflow-y-auto space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
              {selectedUploadedPdf.extractedText || selectedUploadedPdf.extractedSnippet || selectedUploadedPdf.description}
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSaveNewOrCurrent}
          className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Folder className="h-3.5 w-3.5" />
              <span>{savedNotice || 'My Personal Note'}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              {selectedNote && (
                <>
                  <SaveOfflineButton
                    id={`note:${selectedNote.id}`}
                    kind="note"
                    title={title || selectedNote.title}
                    subject={subject}
                    classLevel={classLevel}
                    board="Personal Note"
                    summary={chapter}
                    content={content}
                    route={`/app/notes?note=${encodeURIComponent(selectedNote.id)}`}
                  />
                  <button
                    type="button"
                    onClick={() => toggleBookmarkNote(selectedNote.id)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      bookmarkedNoteIds.includes(selectedNote.id)
                        ? 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-700 dark:text-[#28C7F7]'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>{bookmarkedNoteIds.includes(selectedNote.id) ? t('bookmarked') : t('bookmark')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyContent(selectedNote.id, `${title}\n\n${content}`)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                  >
                    {copiedId === selectedNote.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedId === selectedNote.id ? t('copied') : 'Copy'}</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>PDF / Print</span>
              </button>
              <button
                type="button"
                disabled={aiLoading || !content.trim()}
                onClick={summarizeWithAi}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{aiLoading ? 'Summarizing...' : t('aiSummarize')}</span>
              </button>
              {selectedNote && (
                <button
                  type="button"
                  onClick={() => {
                    deleteNote(selectedNote.id);
                    setSelectedId(CURATED_STUDY_NOTES[0]?.id || null);
                    setTitle('');
                    setContent('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('deleteNote')}</span>
                </button>
              )}
              <button
                type="submit"
                className="rounded-lg bg-[#28C7F7] px-4 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
              >
                {t('saveNote')}
              </button>
            </div>
          </div>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note Title..."
            className="w-full font-display text-lg font-bold bg-transparent border-b border-slate-200 dark:border-slate-800 pb-2 focus:border-blue-500 focus:outline-none"
          />

          <div className="grid gap-3 sm:grid-cols-4">
            <select
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value as ClassLevel)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="9">Class 9</option>
              <option value="10">Class 10</option>
            </select>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value as SubjectId)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              {allSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="Chapter..."
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="text"
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
              placeholder="Folder..."
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="Comma-separated tags (e.g., Definitions, Numericals, Section C)"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          />

          <textarea
            rows={11}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write your revision notes, key definitions, equations, and exam reminders..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed dark:border-slate-700 dark:bg-slate-900 focus:border-blue-500 focus:outline-none"
          />

          {aiSummary && (
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-50/50 p-4 text-xs whitespace-pre-line dark:bg-indigo-950/30">
              <p className="font-bold text-indigo-700 dark:text-indigo-300 mb-1">AI Revision Summary</p>
              {aiSummary}
            </div>
          )}
        </form>
      )}
    </div>
  );
};
