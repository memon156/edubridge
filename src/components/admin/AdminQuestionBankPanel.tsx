import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Copy,
  Database,
  Edit3,
  FileSpreadsheet,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { SOURCE_TIER_LABELS } from '../../data/examBlueprints';
import { useEdu } from '../../context/EduContext';
import type {
  ClassLevel,
  ContentStatus,
  CoverageAuditItem,
  MCQQuestion,
  QuestionDifficulty,
  QuestionSourceTier,
  SolvedQuestion,
  SubjectId,
} from '../../types/edu';

interface AdminQuestionBankPanelProps {
  authToken?: string | null;
  hasFirestoreAdmin: boolean;
  onSyncMcqToFirestore?: (mcq: MCQQuestion) => Promise<void>;
  onDeleteMcqFromFirestore?: (id: string) => Promise<void>;
  onSyncQaToFirestore?: (qa: SolvedQuestion) => Promise<void>;
  onDeleteQaFromFirestore?: (id: string) => Promise<void>;
  onFlash: (msg: string) => void;
  onError: (msg: string) => void;
}

type BankSubTab = 'add-edit' | 'bulk' | 'pdf' | 'coverage';
type QuestionKind = 'mcq' | 'short' | 'long';

type BankItem = (MCQQuestion | SolvedQuestion) & {
  kind: QuestionKind;
  origin: 'admin' | 'builtin';
};

interface SummaryCounts {
  totalMcqs: number;
  totalShort: number;
  totalLong: number;
  adminCustomCount: number;
}

interface BulkResultState {
  dryRun: boolean;
  totalRows: number;
  createdCount: number;
  skippedDuplicateCount: number;
  errorCount: number;
  errors: Array<{ row: number; reason: string }>;
  previewMcqs: MCQQuestion[];
  previewWritten: SolvedQuestion[];
}

interface PdfDraftMcq {
  kind: 'mcq';
  classLevel: ClassLevel;
  subject: string;
  chapterId: string;
  chapterTitle: string;
  topic: string;
  difficulty: QuestionDifficulty;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  sourceTier: QuestionSourceTier;
  sourceReference?: string;
}

interface PdfDraftWritten {
  kind: 'short' | 'long';
  classLevel: ClassLevel;
  subject: string;
  chapterId: string;
  chapterTitle: string;
  difficulty: QuestionDifficulty;
  question: string;
  answer: string;
  marks: number;
  rubricCriteria: string[];
  sourceTier: QuestionSourceTier;
  sourceReference?: string;
}

const DIFFICULTIES: Array<{ value: QuestionDifficulty; label: string }> = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
  { value: 'board-challenge', label: 'Board Challenge' },
];

const SOURCE_TIERS: QuestionSourceTier[] = [
  'stbb-textbook',
  'bise-pattern',
  'verified-past-paper',
  'textbook-exercise',
  'ai-conceptual-practice',
];

const SAMPLE_CSV = `kind,classLevel,subject,chapterId,difficulty,marks,question,optionA,optionB,optionC,optionD,correctIndex,explanation,answer
mcq,10,biology,bio-10-ch1,hard,1,"During vigorous exercise, accumulation of which acid in human skeletal muscle causes fatigue?",Pyruvic acid,Lactic acid,Citric acid,Acetic acid,1,"Under oxygen debt muscles perform anaerobic respiration producing lactic acid.",
short,9,physics,phy-9-ch3,medium,3,"Why does a passenger lurch forward when a fast-moving bus suddenly stops?",,,,,,"State Newton's First Law of Motion (inertia of motion): the lower body stops with the seat while the upper body tends to maintain its forward velocity."`;

const SAMPLE_JSON = `[
  {
    "kind": "mcq",
    "classLevel": "10",
    "subject": "chemistry",
    "chapterId": "chem-10-ch1",
    "difficulty": "board-challenge",
    "marks": 1,
    "question": "If Qc < Kc for a reversible reaction, in which direction does the reaction proceed to attain equilibrium?",
    "options": ["Reverse direction", "Forward direction", "Already at equilibrium", "Reaction stops completely"],
    "correctIndex": 1,
    "explanation": "When Qc < Kc, reactant concentration exceeds equilibrium proportion so the forward reaction dominates.",
    "sourceTier": "bise-pattern"
  }
]`;

export const AdminQuestionBankPanel: React.FC<AdminQuestionBankPanelProps> = ({
  authToken,
  hasFirestoreAdmin,
  onSyncMcqToFirestore,
  onDeleteMcqFromFirestore,
  onSyncQaToFirestore,
  onDeleteQaFromFirestore,
  onFlash,
  onError,
}) => {
  const { allSubjects, allChapters, allDiagrams, allPapers, allTextbooks, uploadedNotes, refreshDynamicContent } =
    useEdu();

  const [subTab, setSubTab] = useState<BankSubTab>('add-edit');

  // Filter & Listing State
  const [filterKind, setFilterKind] = useState<'all' | QuestionKind>('all');
  const [filterClass, setFilterClass] = useState<'all' | ClassLevel>('all');
  const [filterSubject, setFilterSubject] = useState<string>('all');
  const [filterDifficulty, setFilterDifficulty] = useState<'all' | QuestionDifficulty>('all');
  const [filterOrigin, setFilterOrigin] = useState<'all' | 'admin' | 'builtin'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [loadingBank, setLoadingBank] = useState(false);
  const [items, setItems] = useState<BankItem[]>([]);
  const [totalMatching, setTotalMatching] = useState(0);
  const [coverageAudit, setCoverageAudit] = useState<CoverageAuditItem[]>([]);
  const [summaryCounts, setSummaryCounts] = useState<SummaryCounts>({
    totalMcqs: 0,
    totalShort: 0,
    totalLong: 0,
    adminCustomCount: 0,
  });

  // Add / Edit Form State
  const [editingItem, setEditingItem] = useState<{ id: string; kind: QuestionKind } | null>(null);
  const [kind, setKind] = useState<QuestionKind>('mcq');
  const [classLevel, setClassLevel] = useState<ClassLevel>('10');
  const [subject, setSubject] = useState<SubjectId>('biology');
  const [chapterId, setChapterId] = useState<string>('');
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('medium');
  const [sourceTier, setSourceTier] = useState<QuestionSourceTier>('ai-conceptual-practice');
  const [sourceReference, setSourceReference] = useState('');
  const [marks, setMarks] = useState<number>(1);
  const [topic, setTopic] = useState('Core Syllabus');
  const [questionText, setQuestionText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [explanation, setExplanation] = useState('');
  const [answerText, setAnswerText] = useState('');
  const [rubricText, setRubricText] = useState('');
  const [diagramId, setDiagramId] = useState('');
  const [diagramImageUrl, setDiagramImageUrl] = useState('');
  const [isBoardImportant, setIsBoardImportant] = useState(false);
  const [contentStatus, setContentStatus] = useState<ContentStatus>('published');
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [duplicateConflictId, setDuplicateConflictId] = useState<string | null>(null);

  // Bulk Upload State
  const [bulkFormat, setBulkFormat] = useState<'csv' | 'json'>('csv');
  const [bulkClass, setBulkClass] = useState<ClassLevel>('10');
  const [bulkSubject, setBulkSubject] = useState<SubjectId>('biology');
  const [bulkChapterId, setBulkChapterId] = useState<string>('');
  const [bulkRawText, setBulkRawText] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkResultState | null>(null);

  // PDF Import State
  const [pdfSourceType, setPdfSourceType] = useState<'library' | 'base64'>('library');
  const [pdfDocId, setPdfDocId] = useState('');
  const [pdfBase64, setPdfBase64] = useState('');
  const [pdfFileName, setPdfFileName] = useState('');
  const [pdfClass, setPdfClass] = useState<ClassLevel>('10');
  const [pdfSubject, setPdfSubject] = useState<SubjectId>('biology');
  const [pdfChapterId, setPdfChapterId] = useState('');
  const [pdfTargetType, setPdfTargetType] = useState<'mixed' | 'mcq' | 'short' | 'long'>('mixed');
  const [pdfCount, setPdfCount] = useState(6);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfAiUnconfiguredMsg, setPdfAiUnconfiguredMsg] = useState('');
  const [pdfSnippet, setPdfSnippet] = useState('');
  const [draftMcqs, setDraftMcqs] = useState<PdfDraftMcq[]>([]);
  const [draftWritten, setDraftWritten] = useState<PdfDraftWritten[]>([]);
  const [publishingDrafts, setPublishingDrafts] = useState(false);

  const authHeaders = useMemo(
    () => ({
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const chaptersForForm = useMemo(
    () => allChapters.filter((c) => c.classLevel === classLevel && c.subject === subject),
    [allChapters, classLevel, subject]
  );

  const chaptersForBulk = useMemo(
    () => allChapters.filter((c) => c.classLevel === bulkClass && c.subject === bulkSubject),
    [allChapters, bulkClass, bulkSubject]
  );

  const chaptersForPdf = useMemo(
    () => allChapters.filter((c) => c.classLevel === pdfClass && c.subject === pdfSubject),
    [allChapters, pdfClass, pdfSubject]
  );

  const libraryPdfOptions = useMemo(() => {
    const out: Array<{ id: string; label: string }> = [];
    allTextbooks.forEach((tb) => {
      if (tb.storedFileName || tb.extractedText) {
        out.push({ id: tb.id, label: `[Textbook Cl ${tb.classLevel}] ${tb.title}` });
      }
    });
    allPapers.forEach((p) => {
      if (p.storedFileName || p.extractedText) {
        out.push({ id: p.id, label: `[Past Paper ${p.year} Cl ${p.classLevel}] ${p.title}` });
      }
    });
    uploadedNotes.forEach((n) => {
      if (n.storedFileName || n.extractedText) {
        out.push({ id: n.id, label: `[Notes Cl ${n.classLevel}] ${n.title}` });
      }
    });
    return out;
  }, [allTextbooks, allPapers, uploadedNotes]);

  useEffect(() => {
    if (chaptersForForm.length > 0 && !chaptersForForm.some((c) => c.id === chapterId)) {
      setChapterId(chaptersForForm[0].id);
    }
  }, [chaptersForForm, chapterId]);

  useEffect(() => {
    if (chaptersForBulk.length > 0 && !chaptersForBulk.some((c) => c.id === bulkChapterId)) {
      setBulkChapterId(chaptersForBulk[0].id);
    }
  }, [chaptersForBulk, bulkChapterId]);

  useEffect(() => {
    if (chaptersForPdf.length > 0 && !chaptersForPdf.some((c) => c.id === pdfChapterId)) {
      setPdfChapterId(chaptersForPdf[0].id);
    }
  }, [chaptersForPdf, pdfChapterId]);

  useEffect(() => {
    if (libraryPdfOptions.length > 0 && !pdfDocId) {
      setPdfDocId(libraryPdfOptions[0].id);
    }
  }, [libraryPdfOptions, pdfDocId]);

  const fetchBank = useCallback(async () => {
    setLoadingBank(true);
    try {
      const qs = new URLSearchParams({
        kind: filterKind,
        classLevel: filterClass,
        subject: filterSubject,
        difficulty: filterDifficulty,
        origin: filterOrigin,
        search: searchQuery.trim(),
      });
      const res = await fetch(`/api/admin/questions?${qs.toString()}`, {
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Failed to load question bank.');
      }
      const typed = data as {
        totalMatching: number;
        items: BankItem[];
        coverageAudit: CoverageAuditItem[];
        summaryCounts: SummaryCounts;
      };
      setTotalMatching(typed.totalMatching || 0);
      setItems(Array.isArray(typed.items) ? typed.items : []);
      setCoverageAudit(Array.isArray(typed.coverageAudit) ? typed.coverageAudit : []);
      if (typed.summaryCounts) setSummaryCounts(typed.summaryCounts);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to fetch question bank.');
    } finally {
      setLoadingBank(false);
    }
  }, [authToken, filterKind, filterClass, filterSubject, filterDifficulty, filterOrigin, searchQuery, onError]);

  useEffect(() => {
    void fetchBank();
  }, [fetchBank]);

  function resetForm() {
    setEditingItem(null);
    setDuplicateConflictId(null);
    setQuestionText('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectIndex(0);
    setExplanation('');
    setAnswerText('');
    setRubricText('');
    setSourceReference('');
    setDiagramId('');
    setDiagramImageUrl('');
    setIsBoardImportant(false);
    setMarks(kind === 'long' ? 10 : kind === 'short' ? 3 : 1);
  }

  function handleKindSwitch(nextKind: QuestionKind) {
    setKind(nextKind);
    if (!editingItem) {
      setMarks(nextKind === 'long' ? 10 : nextKind === 'short' ? 3 : 1);
    }
  }

  async function handleSaveQuestion(e: React.FormEvent, allowDuplicate = false) {
    e.preventDefault();
    setSavingQuestion(true);
    setDuplicateConflictId(null);
    const chTitle = chaptersForForm.find((c) => c.id === chapterId)?.title || 'Curriculum Chapter';

    const basePayload: Record<string, unknown> = {
      kind,
      type: kind === 'mcq' ? undefined : kind,
      classLevel,
      subject,
      chapterId: chapterId || 'custom-chapter',
      chapterTitle: chTitle,
      difficulty,
      sourceTier,
      sourceReference: sourceReference.trim() || undefined,
      question: questionText.trim(),
      marks,
      diagramId: diagramId.trim() || undefined,
      diagramImageUrl: diagramImageUrl.trim() || undefined,
      isBoardImportant,
      contentStatus,
      allowDuplicate,
    };

    if (kind === 'mcq') {
      basePayload.topic = topic.trim() || 'Core Syllabus';
      basePayload.options = [optA.trim(), optB.trim(), optC.trim(), optD.trim()];
      basePayload.correctIndex = correctIndex;
      basePayload.explanation = explanation.trim();
    } else {
      const rubricCriteria = rubricText
        .split(/\r?\n|,/)
        .map((s) => s.trim())
        .filter(Boolean);
      basePayload.answer = answerText.trim();
      basePayload.rubricCriteria = rubricCriteria;
      basePayload.keyPoints = rubricCriteria;
    }

    try {
      const url = editingItem
        ? `/api/admin/questions/${editingItem.kind}/${encodeURIComponent(editingItem.id)}`
        : '/api/admin/questions';
      const method = editingItem ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: authHeaders,
        body: JSON.stringify(basePayload),
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 409 && !allowDuplicate) {
        const dupId = (data as { duplicateId?: string }).duplicateId || 'existing';
        setDuplicateConflictId(dupId);
        onError((data as { error?: string }).error || 'Duplicate question detected.');
        return;
      }

      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Failed to save question.');
      }

      const saved = (data as { question: BankItem }).question;
      if (hasFirestoreAdmin) {
        if (saved.kind === 'mcq' && onSyncMcqToFirestore) {
          await onSyncMcqToFirestore(saved as MCQQuestion);
        } else if (saved.kind !== 'mcq' && onSyncQaToFirestore) {
          await onSyncQaToFirestore(saved as SolvedQuestion);
        }
      }

      onFlash(editingItem ? 'Question updated in Question Bank.' : 'New question added to Question Bank.');
      resetForm();
      await Promise.all([fetchBank(), refreshDynamicContent()]);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to save question.');
    } finally {
      setSavingQuestion(false);
    }
  }

  function loadItemIntoEditor(item: BankItem, cloneAsNew = false) {
    setSubTab('add-edit');
    setDuplicateConflictId(null);
    setKind(item.kind);
    setClassLevel(item.classLevel);
    setSubject(item.subject);
    setChapterId(item.chapterId);
    setDifficulty(item.difficulty || (item.kind === 'long' ? 'hard' : 'medium'));
    setSourceTier(item.sourceTier || 'ai-conceptual-practice');
    setSourceReference(item.sourceReference || '');
    setMarks(item.marks || (item.kind === 'long' ? 10 : item.kind === 'short' ? 3 : 1));
    setQuestionText(item.question);
    setDiagramId(item.diagramId || '');
    setDiagramImageUrl(item.diagramImageUrl || '');
    setIsBoardImportant(Boolean(item.isBoardImportant));
    setContentStatus(item.contentStatus || 'published');

    if (item.kind === 'mcq') {
      const m = item as MCQQuestion;
      setTopic(m.topic || 'Core Syllabus');
      setOptA(m.options[0] || '');
      setOptB(m.options[1] || '');
      setOptC(m.options[2] || '');
      setOptD(m.options[3] || '');
      setCorrectIndex(m.correctIndex || 0);
      setExplanation(m.explanation || '');
      setAnswerText('');
      setRubricText('');
    } else {
      const q = item as SolvedQuestion;
      setAnswerText(q.answer || '');
      setRubricText((q.rubricCriteria || q.keyPoints || []).join('\n'));
      setOptA('');
      setOptB('');
      setOptC('');
      setOptD('');
      setExplanation('');
    }

    setEditingItem(cloneAsNew ? null : { id: item.id, kind: item.kind });
    onFlash(cloneAsNew ? 'Loaded as new editable copy.' : `Editing ${item.id}.`);
  }

  async function handleDeleteItem(item: BankItem) {
    if (item.origin !== 'admin') return;
    try {
      const kindPath = item.kind === 'mcq' ? 'mcq' : 'qa';
      const res = await fetch(`/api/admin/questions/${kindPath}/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Failed to delete question.');
      }
      if (hasFirestoreAdmin) {
        if (item.kind === 'mcq' && onDeleteMcqFromFirestore) {
          await onDeleteMcqFromFirestore(item.id);
        } else if (item.kind !== 'mcq' && onDeleteQaFromFirestore) {
          await onDeleteQaFromFirestore(item.id);
        }
      }
      onFlash(`Deleted ${item.id}.`);
      await Promise.all([fetchBank(), refreshDynamicContent()]);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to delete question.');
    }
  }

  async function runBulkImport(dryRun: boolean) {
    if (!bulkRawText.trim()) {
      onError('Paste CSV or JSON rows or select a file first.');
      return;
    }
    setBulkBusy(true);
    try {
      const res = await fetch('/api/admin/questions/bulk', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders,
        body: JSON.stringify({
          format: bulkFormat,
          rawText: bulkRawText,
          defaultClassLevel: bulkClass,
          defaultSubject: bulkSubject,
          defaultChapterId: bulkChapterId || 'custom-chapter',
          dryRun,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Bulk import failed.');
      }
      const typed = data as BulkResultState;
      setBulkResult(typed);
      if (!dryRun) {
        onFlash(`Imported ${typed.createdCount} questions (${typed.skippedDuplicateCount} duplicates skipped).`);
        await Promise.all([fetchBank(), refreshDynamicContent()]);
      } else {
        onFlash(`Dry run validated ${typed.createdCount} new items (${typed.errorCount} errors).`);
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setBulkBusy(false);
    }
  }

  function handleBulkFileSelect(file: File | null) {
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.json')) {
      setBulkFormat('json');
    } else {
      setBulkFormat('csv');
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBulkRawText(reader.result);
        setBulkResult(null);
      }
    };
    reader.readAsText(file);
  }

  function handlePdfFileSelect(file: File | null) {
    if (!file) return;
    setPdfFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPdfBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleExtractFromPdf() {
    setPdfBusy(true);
    setPdfAiUnconfiguredMsg('');
    setPdfSnippet('');
    try {
      const chTitle = chaptersForPdf.find((c) => c.id === pdfChapterId)?.title || 'Imported PDF Chapter';
      const res = await fetch('/api/admin/questions/import-pdf', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders,
        body: JSON.stringify({
          sourceType: pdfSourceType,
          docId: pdfSourceType === 'library' ? pdfDocId : undefined,
          fileBase64: pdfSourceType === 'base64' ? pdfBase64 : undefined,
          classLevel: pdfClass,
          subject: pdfSubject,
          chapterId: pdfChapterId || 'custom-chapter',
          chapterTitle: chTitle,
          targetType: pdfTargetType,
          count: pdfCount,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        aiUnconfigured?: boolean;
        extractedSnippet?: string;
        sourceLabel?: string;
        drafts?: { mcqs?: PdfDraftMcq[]; written?: PdfDraftWritten[] };
      };

      if (res.status === 503 && data.aiUnconfigured) {
        setPdfAiUnconfiguredMsg(data.error || 'Gemini API key is not configured on the server.');
        setPdfSnippet(data.extractedSnippet || '');
        return;
      }

      if (!res.ok) {
        throw new Error(data.error || 'PDF extraction failed.');
      }

      setPdfSnippet(data.extractedSnippet || '');
      const mcqs = Array.isArray(data.drafts?.mcqs) ? data.drafts!.mcqs : [];
      const written = Array.isArray(data.drafts?.written) ? data.drafts!.written : [];
      setDraftMcqs(mcqs);
      setDraftWritten(written);
      onFlash(`Extracted ${mcqs.length} MCQ drafts and ${written.length} written drafts from "${data.sourceLabel || 'PDF'}".`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'PDF extraction failed.');
    } finally {
      setPdfBusy(false);
    }
  }

  async function handlePublishPdfDrafts() {
    const itemsPayload = [
      ...draftMcqs.map((m) => ({ ...m, marks: 1 })),
      ...draftWritten.map((w) => ({ ...w })),
    ];
    if (itemsPayload.length === 0) return;

    setPublishingDrafts(true);
    try {
      const res = await fetch('/api/admin/questions/bulk', {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders,
        body: JSON.stringify({
          items: itemsPayload,
          defaultClassLevel: pdfClass,
          defaultSubject: pdfSubject,
          defaultChapterId: pdfChapterId || 'custom-chapter',
          dryRun: false,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as BulkResultState & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to publish extracted drafts.');
      }
      onFlash(`Published ${data.createdCount} extracted questions to the bank.`);
      setDraftMcqs([]);
      setDraftWritten([]);
      await Promise.all([fetchBank(), refreshDynamicContent()]);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Failed to publish drafts.');
    } finally {
      setPublishingDrafts(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Bar */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A8B7CA]">Total MCQs (Bank)</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summaryCounts.totalMcqs}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A8B7CA]">Short Questions (Sec B)</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summaryCounts.totalShort}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-[11px] font-semibold text-slate-500 dark:text-[#A8B7CA]">Long Questions (Sec C)</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summaryCounts.totalLong}
          </p>
        </div>
        <div className="rounded-2xl border border-cyan-200 bg-cyan-50/70 p-4 dark:border-[#28C7F7]/40 dark:bg-[#0D1B2D]">
          <p className="text-[11px] font-semibold text-cyan-700 dark:text-[#28C7F7]">Admin Custom Additions</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-cyan-900 dark:text-white">
            {summaryCounts.adminCustomCount}
          </p>
        </div>
      </div>

      {/* Authoring & Ingestion Tools Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-[#1E3554]">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Sindh Board Question Bank Studio
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              Add single MCQs/Short/Long questions, bulk upload CSV/JSON, extract drafts from PDFs, and audit chapter coverage.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'add-edit', label: editingItem ? 'Edit Question' : 'Add / Edit Question', icon: Plus },
                { id: 'bulk', label: 'Bulk CSV / JSON', icon: FileSpreadsheet },
                { id: 'pdf', label: 'Import from PDF', icon: Sparkles },
                { id: 'coverage', label: 'Coverage Audit', icon: Database },
              ] as const
            ).map((tItem) => {
              const Icon = tItem.icon;
              return (
                <button
                  key={tItem.id}
                  type="button"
                  onClick={() => setSubTab(tItem.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    subTab === tItem.id
                      ? 'bg-[#28C7F7] text-[#07111F]'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#1E3554] dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tItem.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* SUB-TAB 1: ADD / EDIT QUESTION */}
        {subTab === 'add-edit' && (
          <form onSubmit={(e) => void handleSaveQuestion(e, false)} className="space-y-4">
            {editingItem && (
              <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-300">
                <span>
                  Editing admin question <strong className="font-mono">{editingItem.id}</strong>
                </span>
                <button type="button" onClick={resetForm} className="font-bold underline">
                  Cancel Edit
                </button>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Question Type</label>
                <select
                  value={kind}
                  disabled={Boolean(editingItem)}
                  onChange={(e) => handleKindSwitch(e.target.value as QuestionKind)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="mcq">Section A — MCQ</option>
                  <option value="short">Section B — Short Question</option>
                  <option value="long">Section C — Long Question</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Class</label>
                <select
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value as ClassLevel)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="9">Class 9</option>
                  <option value="10">Class 10</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Subject</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value as SubjectId)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {allSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Chapter</label>
                <select
                  value={chapterId}
                  onChange={(e) => setChapterId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {chaptersForForm.length === 0 ? (
                    <option value="custom-chapter">General Syllabus</option>
                  ) : (
                    chaptersForForm.map((c) => (
                      <option key={c.id} value={c.id}>
                        Ch {c.number}: {c.title}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {DIFFICULTIES.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Source Provenance</label>
                <select
                  value={sourceTier}
                  onChange={(e) => setSourceTier(e.target.value as QuestionSourceTier)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {SOURCE_TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      {SOURCE_TIER_LABELS[tier].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Source Ref (Optional)</label>
                <input
                  type="text"
                  value={sourceReference}
                  onChange={(e) => setSourceReference(e.target.value)}
                  placeholder="e.g. BISE Hyd 2023 Q2(iv)"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Marks</label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={marks}
                  onChange={(e) => setMarks(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Workflow Status</label>
                <select
                  value={contentStatus}
                  onChange={(e) => setContentStatus(e.target.value as ContentStatus)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="published">Published</option>
                  <option value="verified">Verified</option>
                  <option value="under-review">Under Review</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold">Question Statement *</label>
              <textarea
                rows={3}
                required
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                placeholder="Write a clear, conceptual Sindh Board examination question..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>

            {kind === 'mcq' ? (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]/60">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Option A *</label>
                    <input
                      type="text"
                      required
                      value={optA}
                      onChange={(e) => setOptA(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Option B *</label>
                    <input
                      type="text"
                      required
                      value={optB}
                      onChange={(e) => setOptB(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Option C *</label>
                    <input
                      type="text"
                      required
                      value={optC}
                      onChange={(e) => setOptC(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Option D *</label>
                    <input
                      type="text"
                      required
                      value={optD}
                      onChange={(e) => setOptD(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Correct Option</label>
                    <select
                      value={correctIndex}
                      onChange={(e) => setCorrectIndex(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                    >
                      <option value={0}>Option A</option>
                      <option value={1}>Option B</option>
                      <option value={2}>Option C</option>
                      <option value={3}>Option D</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Topic Tag</label>
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="e.g. Gaseous Exchange"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Linked Diagram (Optional)</label>
                    <select
                      value={diagramId}
                      onChange={(e) => setDiagramId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                    >
                      <option value="">None</option>
                      {allDiagrams.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">Concept Explanation</label>
                  <textarea
                    rows={2}
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    placeholder="Explain why the correct answer is valid and why distractors fail..."
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D]/60">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold">Model Board Answer *</label>
                  <textarea
                    rows={4}
                    required
                    value={answerText}
                    onChange={(e) => setAnswerText(e.target.value)}
                    placeholder="Provide complete Sindh Board scoring-key answer with definitions, equations, or steps..."
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">
                      Marking Rubric Criteria (one per line or comma-separated)
                    </label>
                    <textarea
                      rows={2}
                      value={rubricText}
                      onChange={(e) => setRubricText(e.target.value)}
                      placeholder="1 mark for formula&#10;1 mark for substitution&#10;1 mark for SI unit"
                      className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                    />
                  </div>
                  <div className="space-y-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold">Linked Diagram (Optional)</label>
                      <select
                        value={diagramId}
                        onChange={(e) => setDiagramId(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                      >
                        <option value="">None</option>
                        {allDiagrams.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold">Diagram Image URL (Optional)</label>
                      <input
                        type="url"
                        value={diagramImageUrl}
                        onChange={(e) => setDiagramImageUrl(e.target.value)}
                        placeholder="https://... or /assets/..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBoardImportant}
                  onChange={(e) => setIsBoardImportant(e.target.checked)}
                />
                Flag as High-Frequency Board Important Question
              </label>

              <div className="flex flex-wrap items-center gap-2">
                {duplicateConflictId && (
                  <button
                    type="button"
                    disabled={savingQuestion}
                    onClick={(e) => void handleSaveQuestion(e as unknown as React.FormEvent, true)}
                    className="rounded-lg border border-amber-400 bg-amber-100 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-200"
                  >
                    Save Anyway (Confirm Duplicate)
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingQuestion}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
                >
                  {savingQuestion ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                  {editingItem ? 'Update Question' : 'Publish Question'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* SUB-TAB 2: BULK CSV / JSON */}
        {subTab === 'bulk' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bulkFormat}
                  onChange={(e) => setBulkFormat(e.target.value as 'csv' | 'json')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="csv">CSV Format</option>
                  <option value="json">JSON Array Format</option>
                </select>
                <select
                  value={bulkClass}
                  onChange={(e) => setBulkClass(e.target.value as ClassLevel)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="9">Default: Class 9</option>
                  <option value="10">Default: Class 10</option>
                </select>
                <select
                  value={bulkSubject}
                  onChange={(e) => setBulkSubject(e.target.value as SubjectId)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {allSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      Default: {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={bulkChapterId}
                  onChange={(e) => setBulkChapterId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {chaptersForBulk.map((c) => (
                    <option key={c.id} value={c.id}>
                      Ch {c.number}: {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setBulkFormat('csv');
                    setBulkRawText(SAMPLE_CSV);
                    setBulkResult(null);
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-slate-50 dark:border-[#1E3554] dark:hover:bg-[#0D1B2D]"
                >
                  Load Sample CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkFormat('json');
                    setBulkRawText(SAMPLE_JSON);
                    setBulkResult(null);
                  }}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold hover:bg-slate-50 dark:border-[#1E3554] dark:hover:bg-[#0D1B2D]"
                >
                  Load Sample JSON
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-300 bg-cyan-50 px-2.5 py-1.5 text-[11px] font-bold text-cyan-800 dark:border-[#28C7F7]/40 dark:bg-[#0D1B2D] dark:text-[#28C7F7]">
                  <Upload className="h-3.5 w-3.5" />
                  Upload File
                  <input
                    type="file"
                    accept=".csv,.json,.txt"
                    className="hidden"
                    onChange={(e) => handleBulkFileSelect(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            </div>

            <textarea
              rows={8}
              value={bulkRawText}
              onChange={(e) => setBulkRawText(e.target.value)}
              placeholder="Paste CSV rows (with header) or JSON array of MCQ / Short / Long items..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void runBulkImport(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold hover:bg-slate-50 dark:border-[#1E3554] dark:hover:bg-[#0D1B2D]"
              >
                {bulkBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Filter className="h-3.5 w-3.5" />}
                Validate Preview (Dry Run)
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void runBulkImport(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
              >
                {bulkBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                Commit Bulk Import
              </button>
            </div>

            {bulkResult && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-4 font-mono">
                  <span>Rows: <strong>{bulkResult.totalRows}</strong></span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Valid New: <strong>{bulkResult.createdCount}</strong>
                  </span>
                  <span className="text-amber-600 dark:text-amber-400">
                    Duplicates Skipped: <strong>{bulkResult.skippedDuplicateCount}</strong>
                  </span>
                  <span className="text-rose-600 dark:text-rose-400">
                    Errors: <strong>{bulkResult.errorCount}</strong>
                  </span>
                </div>
                {bulkResult.errors.length > 0 && (
                  <ul className="space-y-1 text-rose-600 dark:text-rose-400">
                    {bulkResult.errors.map((er) => (
                      <li key={`${er.row}-${er.reason}`}>
                        Row {er.row}: {er.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {/* SUB-TAB 3: IMPORT FROM PDF */}
        {subTab === 'pdf' && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">PDF Source</label>
                <select
                  value={pdfSourceType}
                  onChange={(e) => setPdfSourceType(e.target.value as 'library' | 'base64')}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="library">Uploaded Library PDF (Textbooks / Papers / Notes)</option>
                  <option value="base64">Direct PDF Upload (Up to 12 MB)</option>
                </select>
              </div>

              {pdfSourceType === 'library' ? (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold">Select Library PDF</label>
                  <select
                    value={pdfDocId}
                    onChange={(e) => setPdfDocId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                  >
                    {libraryPdfOptions.length === 0 ? (
                      <option value="">No uploaded PDFs with text found yet</option>
                    ) : (
                      libraryPdfOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              ) : (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold">Choose PDF File</label>
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(e) => handlePdfFileSelect(e.target.files?.[0] || null)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                  />
                  {pdfFileName && <p className="mt-1 text-[11px] text-cyan-600 dark:text-[#28C7F7]">{pdfFileName}</p>}
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-semibold">Extraction Target</label>
                <select
                  value={pdfTargetType}
                  onChange={(e) => setPdfTargetType(e.target.value as 'mixed' | 'mcq' | 'short' | 'long')}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="mixed">Mixed (MCQs + Short + Long)</option>
                  <option value="mcq">MCQs Only</option>
                  <option value="short">Short Questions (Sec B)</option>
                  <option value="long">Long Questions (Sec C)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Target Class</label>
                <select
                  value={pdfClass}
                  onChange={(e) => setPdfClass(e.target.value as ClassLevel)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="9">Class 9</option>
                  <option value="10">Class 10</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Target Subject</label>
                <select
                  value={pdfSubject}
                  onChange={(e) => setPdfSubject(e.target.value as SubjectId)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {allSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Target Chapter</label>
                <select
                  value={pdfChapterId}
                  onChange={(e) => setPdfChapterId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {chaptersForPdf.map((c) => (
                    <option key={c.id} value={c.id}>
                      Ch {c.number}: {c.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold">Draft Count (2–12)</label>
                <input
                  type="number"
                  min={2}
                  max={12}
                  value={pdfCount}
                  onChange={(e) => setPdfCount(Math.max(2, Math.min(12, Number(e.target.value) || 6)))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={pdfBusy}
              onClick={() => void handleExtractFromPdf()}
              className="inline-flex items-center gap-2 rounded-xl bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
            >
              {pdfBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Extract Question Drafts from PDF
            </button>

            {pdfAiUnconfiguredMsg && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200 space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {pdfAiUnconfiguredMsg}
                </div>
                {pdfSnippet && (
                  <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-white/80 p-2.5 font-mono text-[11px] dark:bg-[#07111F]">
                    {pdfSnippet}
                  </pre>
                )}
              </div>
            )}

            {(draftMcqs.length > 0 || draftWritten.length > 0) && (
              <div className="space-y-3 rounded-xl border border-cyan-200 bg-cyan-50/40 p-4 dark:border-[#28C7F7]/40 dark:bg-[#0D1B2D]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    Review &amp; Edit Extracted Drafts ({draftMcqs.length} MCQs · {draftWritten.length} Written)
                  </h4>
                  <button
                    type="button"
                    disabled={publishingDrafts}
                    onClick={() => void handlePublishPdfDrafts()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-600 disabled:opacity-60"
                  >
                    {publishingDrafts ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    Publish All Drafts
                  </button>
                </div>

                {draftMcqs.map((dm, idx) => (
                  <div
                    key={`dm-${idx}`}
                    className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-[#1E3554] dark:bg-[#12243A] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-cyan-600 dark:text-[#28C7F7]">
                        MCQ Draft #{idx + 1} · {dm.difficulty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDraftMcqs((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 hover:text-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={dm.question}
                      onChange={(e) =>
                        setDraftMcqs((prev) => prev.map((row, i) => (i === idx ? { ...row, question: e.target.value } : row)))
                      }
                      className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    />
                    <div className="grid gap-1.5 sm:grid-cols-4">
                      {dm.options.map((op, oIdx) => (
                        <input
                          key={oIdx}
                          type="text"
                          value={op}
                          onChange={(e) =>
                            setDraftMcqs((prev) =>
                              prev.map((row, i) => {
                                if (i !== idx) return row;
                                const nextOpts = [...row.options] as [string, string, string, string];
                                nextOpts[oIdx] = e.target.value;
                                return { ...row, options: nextOpts };
                              })
                            )
                          }
                          className={`rounded border px-2 py-1 text-[11px] ${
                            dm.correctIndex === oIdx
                              ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/30'
                              : 'border-slate-200 bg-slate-50 dark:border-[#1E3554] dark:bg-[#0D1B2D]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                ))}

                {draftWritten.map((dw, idx) => (
                  <div
                    key={`dw-${idx}`}
                    className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-[#1E3554] dark:bg-[#12243A] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-indigo-600 dark:text-indigo-300">
                        {dw.kind.toUpperCase()} Draft #{idx + 1} · {dw.marks} Marks
                      </span>
                      <button
                        type="button"
                        onClick={() => setDraftWritten((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 hover:text-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={dw.question}
                      onChange={(e) =>
                        setDraftWritten((prev) => prev.map((row, i) => (i === idx ? { ...row, question: e.target.value } : row)))
                      }
                      className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    />
                    <textarea
                      rows={2}
                      value={dw.answer}
                      onChange={(e) =>
                        setDraftWritten((prev) => prev.map((row, i) => (i === idx ? { ...row, answer: e.target.value } : row)))
                      }
                      className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SUB-TAB 4: COVERAGE AUDIT */}
        {subTab === 'coverage' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-[#1E3554] dark:text-[#A8B7CA]">
                  <th className="py-2 pr-3">Class &amp; Subject</th>
                  <th className="py-2 px-2">Chapters</th>
                  <th className="py-2 px-2">MCQs</th>
                  <th className="py-2 px-2">Short (B)</th>
                  <th className="py-2 px-2">Long (C)</th>
                  <th className="py-2 px-2">Board-Challenge</th>
                  <th className="py-2 px-2">Gaps</th>
                  <th className="py-2 pl-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E3554]">
                {coverageAudit.map((row) => (
                  <tr key={`${row.classLevel}-${row.subject}`}>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">
                      Class {row.classLevel} · {row.subjectName}
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">
                      {row.chaptersWithMcqs}/{row.totalChapters}
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">{row.mcqCount}</td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">{row.shortCount}</td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">{row.longCount}</td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">
                      <span
                        className={
                          row.boardChallengeCount === 0
                            ? 'font-bold text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {row.boardChallengeCount}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                      {row.missingChapters.length > 0 ? (
                        <span className="text-rose-600 dark:text-rose-400">
                          {row.missingChapters.length} empty ch.
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">Covered</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setClassLevel(row.classLevel);
                          setSubject(row.subject);
                          setSubTab('add-edit');
                        }}
                        className="rounded-lg border border-cyan-300 px-2.5 py-1 text-[11px] font-bold text-cyan-700 hover:bg-cyan-50 dark:border-[#28C7F7]/40 dark:text-[#28C7F7] dark:hover:bg-[#0D1B2D]"
                      >
                        Add Questions
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Question Bank Browser & Editor */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Question Bank Repository ({totalMatching} matching)
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              Inspect built-in STBB/BISE items and edit or delete admin-added questions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchBank()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-[#1E3554] dark:hover:bg-[#0D1B2D]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingBank ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search question text or topic..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-2.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
          </div>
          <select
            value={filterKind}
            onChange={(e) => setFilterKind(e.target.value as 'all' | QuestionKind)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          >
            <option value="all">All Types</option>
            <option value="mcq">MCQs</option>
            <option value="short">Short (Sec B)</option>
            <option value="long">Long (Sec C)</option>
          </select>
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value as 'all' | ClassLevel)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          >
            <option value="all">Classes 9 &amp; 10</option>
            <option value="9">Class 9</option>
            <option value="10">Class 10</option>
          </select>
          <select
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          >
            <option value="all">All Subjects</option>
            {allSubjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={filterDifficulty}
            onChange={(e) => setFilterDifficulty(e.target.value as 'all' | QuestionDifficulty)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
          >
            <option value="all">All Difficulties</option>
            {DIFFICULTIES.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500 dark:text-[#A8B7CA]">Origin:</span>
          {(['all', 'admin', 'builtin'] as const).map((or) => (
            <button
              key={or}
              type="button"
              onClick={() => setFilterOrigin(or)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                filterOrigin === or
                  ? 'bg-[#28C7F7] text-[#07111F]'
                  : 'border border-slate-200 text-slate-600 dark:border-[#1E3554] dark:text-[#A8B7CA]'
              }`}
            >
              {or === 'all' ? 'All Items' : or === 'admin' ? 'Admin Custom Only' : 'Built-in Syllabus'}
            </button>
          ))}
        </div>

        <div className="max-h-[460px] overflow-y-auto space-y-2 pr-1">
          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-[#1E3554] dark:text-[#A8B7CA]">
              <BookOpen className="mx-auto mb-2 h-6 w-6 opacity-50" />
              No questions match these filters.
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.kind}-${item.id}`}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1E3554] dark:bg-[#0D1B2D]/70"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded bg-[#07111F] px-1.5 py-0.5 font-mono font-bold text-[#28C7F7] uppercase">
                      {item.kind}
                    </span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Cl {item.classLevel} · {item.subject}
                    </span>
                    <span className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] dark:border-[#1E3554]">
                      {item.difficulty || 'medium'}
                    </span>
                    <span className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-mono dark:border-[#1E3554]">
                      {item.marks || (item.kind === 'long' ? 10 : item.kind === 'short' ? 3 : 1)}m
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        item.origin === 'admin'
                          ? 'bg-cyan-100 text-cyan-800 dark:bg-[#28C7F7]/20 dark:text-[#28C7F7]'
                          : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {item.origin === 'admin' ? 'Admin' : 'Built-in'}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-900 dark:text-white line-clamp-2">{item.question}</p>
                  <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA] truncate">
                    {item.chapterTitle} {item.sourceReference ? `· ${item.sourceReference}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.origin === 'admin' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => loadItemIntoEditor(item, false)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:border-[#1E3554] dark:bg-[#12243A] dark:hover:bg-[#1E3554]"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => loadItemIntoEditor(item, true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:border-[#1E3554] dark:bg-[#12243A] dark:hover:bg-[#1E3554]"
                    >
                      <Copy className="h-3 w-3" />
                      Customize Copy
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
