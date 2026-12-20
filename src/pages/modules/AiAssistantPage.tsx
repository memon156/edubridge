import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookmarkPlus,
  BookOpen,
  Bot,
  CalendarPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  ImagePlus,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Target,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { RichMessageRenderer } from '../../components/RichMessageRenderer';
import { useEdu } from '../../context/EduContext';
import { FORMULAS } from '../../data/formulas';
import { runOfflineTutor, type AnswerStyle } from '../../data/offlineTutor';
import { getSubjectTos } from '../../data/syllabusTos';
import { auth } from '../../lib/firebase';
import {
  deleteConversationCloud,
  loadConversationsCloud,
  saveConversationCloud,
} from '../../lib/firestoreStore';
import type {
  AiConversationThread,
  ChatMessage,
  ClassLevel,
  MCQQuestion,
  StudentNote,
  SubjectId,
  TutorSubjectId,
} from '../../types/edu';

type AnswerStyleOption =
  | 'auto'
  | 'simple'
  | 'detailed'
  | 'board-exam'
  | 'short'
  | 'long'
  | 'mcq'
  | 'numerical'
  | 'differences'
  | 'equations'
  | 'definitions'
  | 'exam-prep'
  | 'urdu'
  | 'roman-urdu';

type SubModeOption =
  | 'standard'
  | 'check-answer'
  | 'grammar-translate'
  | 'why-right-wrong'
  | 'revision-notes'
  | 'step-by-step';

type ResponseLangOption = 'auto' | 'en' | 'ur' | 'roman-ur' | 'sd';

const TUTOR_SUBJECTS: Array<{ id: TutorSubjectId; label: string }> = [
  { id: 'biology', label: 'Biology (Sindh Board)' },
  { id: 'physics', label: 'Physics (Sindh Board)' },
  { id: 'chemistry', label: 'Chemistry (Sindh Board)' },
  { id: 'mathematics', label: 'Mathematics (Sindh Board)' },
  { id: 'computer-science', label: 'Computer Science' },
  { id: 'english', label: 'English' },
  { id: 'urdu', label: 'Urdu (اردو)' },
  { id: 'sindhi', label: 'Sindhi (سنڌي)' },
  { id: 'pakistan-studies', label: 'Pakistan Studies' },
  { id: 'islamiat', label: 'Islamiat' },
  { id: 'general-science', label: 'General Science' },
  { id: 'general-knowledge', label: 'General Knowledge & Tech' },
];

const CAPABILITY_PRESETS: Array<{
  id: string;
  label: string;
  style: AnswerStyleOption;
  subMode: SubModeOption;
  hint?: boolean;
  starter?: string;
}> = [
  { id: 'explain', label: 'Explain Concept', style: 'simple', subMode: 'standard' },
  { id: 'math', label: 'Step-by-Step Math / Numerical', style: 'numerical', subMode: 'step-by-step' },
  { id: 'check', label: 'Check My Answer', style: 'board-exam', subMode: 'check-answer' },
  { id: 'lang', label: 'Grammar & Translate (En/Ur/Sd)', style: 'auto', subMode: 'grammar-translate' },
  { id: 'why', label: 'Why Right / Wrong', style: 'detailed', subMode: 'why-right-wrong' },
  { id: 'notes', label: 'Chapter Revision Sheet', style: 'detailed', subMode: 'revision-notes' },
  { id: 'board', label: 'Board Important Qs', style: 'exam-prep', subMode: 'standard' },
];

const SUGGESTED_PROMPTS = [
  'Give most important Sindh Board Class 9 Bio Ch 1 short & long questions.',
  'Compare Prokaryotic vs Eukaryotic cells and Breathing vs Respiration in a table.',
  'Derive the 2nd and 3rd Equations of Motion step by step.',
  'Balance NH₃ + O₂ → NO + H₂O and find moles in 40 g of H₂SO₄.',
  'Check my grammar and translate into Urdu: "Hard work is the key to success in examinations."',
  'Explain Shah Abdul Latif Bhittai poetry message (سنڌي/Urdu) and central idea tips.',
];

const WELCOME_MSG: ChatMessage = {
  id: 'welcome-ai',
  role: 'assistant',
  content:
    'Ask any **Sindh Board Class 9 & 10** question: concept explanations, step-by-step math & physics numericals, written answer evaluation, English/Urdu/Sindhi grammar & translation, balanced chemical equations, or board-exam marking tips.',
  timestamp: new Date().toISOString(),
  source: 'gemini',
};

function createThread(classLevel: ClassLevel | 'general', subject: TutorSubjectId): AiConversationThread {
  return {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: 'New Study Session',
    subject,
    classLevel,
    messages: [WELCOME_MSG],
    updatedAt: new Date().toISOString(),
  };
}

function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9\u0600-\u06FF]+/i)
    .filter((w) => w.length >= 3)
    .slice(0, 12);
}

function extractMatchingSnippet(fullText: string | undefined, words: string[], maxLen = 700): string {
  if (!fullText) return '';
  const clean = fullText.trim();
  if (!clean) return '';
  if (words.length === 0) return clean.slice(0, maxLen);
  const lower = clean.toLowerCase();
  for (const w of words) {
    const idx = lower.indexOf(w);
    if (idx >= 0) {
      const start = Math.max(0, idx - 120);
      return clean.slice(start, start + maxLen);
    }
  }
  return clean.slice(0, Math.min(400, maxLen));
}

function findRelevantNotes(notes: StudentNote[], words: string[], subject: TutorSubjectId): StudentNote[] {
  if (notes.length === 0) return [];
  const scored = notes
    .map((n) => {
      const hay = `${n.title} ${n.chapter} ${n.tags.join(' ')} ${n.content}`.toLowerCase();
      let score = n.subject === subject ? 2 : 0;
      for (const w of words) {
        if (hay.includes(w)) score += 3;
      }
      return { note: n, score };
    })
    .filter((item) => item.score >= 3)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  return scored.map((s) => s.note);
}

export const AiAssistantPage: React.FC = () => {
  const {
    t,
    profile,
    language,
    notes,
    uploadedNotes,
    allTextbooks,
    allSolvedQa,
    allMcqs,
    allChapters,
    quizHistory,
    examSimAttempts,
    recordQuizAttempt,
    addNote,
    addTask,
    isOnline,
    authSession,
    pushNotification,
  } = useEdu();
  const [searchParams, setSearchParams] = useSearchParams();

  const storageKey = useMemo(
    () => `edubridge_ai_threads_${authSession?.userId || 'guest'}`,
    [authSession?.userId]
  );

  const [classLevel, setClassLevel] = useState<ClassLevel | 'general'>(profile.classLevel);
  const [subject, setSubject] = useState<TutorSubjectId>('biology');
  const [style, setStyle] = useState<AnswerStyleOption>('auto');
  const [subMode, setSubMode] = useState<SubModeOption>('standard');
  const [hintMode, setHintMode] = useState(false);
  const [replyLang, setReplyLang] = useState<ResponseLangOption>(language === 'ur' ? 'ur' : 'auto');
  const [includeNotes, setIncludeNotes] = useState(true);
  const [activePanel, setActivePanel] = useState<'chat' | 'quiz'>('chat');
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [prefillNotice, setPrefillNotice] = useState('');

  const [threads, setThreads] = useState<AiConversationThread[]>(() => {
    try {
      const raw = localStorage.getItem(`edubridge_ai_threads_${authSession?.userId || 'guest'}`);
      if (raw) {
        const parsed = JSON.parse(raw) as AiConversationThread[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore cache parse issues
    }
    return [createThread(profile.classLevel, 'biology')];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => threads[0].id);

  const [input, setInput] = useState('');
  const [imageAttachment, setImageAttachment] = useState<{ name: string; mimeType: string; base64: string } | null>(null);
  const [imagePreviews, setImagePreviews] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState<{ message: string; retryPrompt: string; unconfigured?: boolean } | null>(null);
  const [stoppedNotice, setStoppedNotice] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNoteIds, setSavedNoteIds] = useState<Set<string>>(new Set());
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Interactive AI Quiz & Weak-Topic Lab State
  const [quizChapterOrTopic, setQuizChapterOrTopic] = useState('');
  const [quizCount, setQuizCount] = useState<3 | 5 | 10>(5);
  const [quizDifficulty, setQuizDifficulty] = useState<'mixed' | 'easy' | 'medium' | 'hard'>('mixed');
  const [focusWeakTopics, setFocusWeakTopics] = useState(true);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState('');
  const [generatedQuiz, setGeneratedQuiz] = useState<MCQQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [quizPlannerSent, setQuizPlannerSent] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const userAbortedRef = useRef<boolean>(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const loadedStorageKeyRef = useRef<string | null>(null);
  const cloudLoadedUidRef = useRef<string | null>(null);
  const prefillHandledRef = useRef<string>('');
  const lastAttachmentRef = useRef<{ name: string; mimeType: string; base64: string } | null>(null);

  // Read URL deep-link parameters once per query change (?prompt=...&subject=...&classLevel=...&mode=...)
  useEffect(() => {
    const qPrompt = searchParams.get('prompt');
    const qSubject = searchParams.get('subject');
    const qClass = searchParams.get('classLevel');
    const qMode = searchParams.get('mode');
    const sig = `${qPrompt || ''}|${qSubject || ''}|${qClass || ''}|${qMode || ''}`;
    if (!qPrompt && !qSubject && !qClass && !qMode) return;
    if (prefillHandledRef.current === sig) return;
    prefillHandledRef.current = sig;

    if (qSubject && TUTOR_SUBJECTS.some((s) => s.id === qSubject)) {
      setSubject(qSubject as TutorSubjectId);
    }
    if (qClass === '9' || qClass === '10' || qClass === 'general') {
      setClassLevel(qClass);
    }
    if (qMode === 'quiz') {
      setActivePanel('quiz');
    } else if (qPrompt) {
      setActivePanel('chat');
      setInput(qPrompt);
      setPrefillNotice('Question loaded — review or press Send.');
      window.setTimeout(() => composerRef.current?.focus(), 60);
    }
    // Clear query string cleanly so browser refresh doesn't overwrite edits
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const detectedWeakTopics = useMemo(() => {
    const counts = new Map<string, number>();
    quizHistory.slice(0, 12).forEach((attempt) => {
      if (subject !== 'general-science' && subject !== 'general-knowledge' && attempt.subject !== 'all' && attempt.subject !== subject) {
        return;
      }
      (attempt.weakTopics || []).forEach((topic) => {
        counts.set(topic, (counts.get(topic) || 0) + 1);
      });
    });
    examSimAttempts.slice(0, 8).forEach((sim) => {
      if (subject !== 'general-science' && subject !== 'general-knowledge' && sim.subject !== subject) return;
      (sim.weakChapters || []).forEach((ch) => {
        counts.set(ch, (counts.get(ch) || 0) + 1);
      });
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([topic]) => topic);
  }, [quizHistory, examSimAttempts, subject]);

  const subjectChapters = useMemo(() => {
    return allChapters.filter(
      (c) =>
        c.subject === subject &&
        (classLevel === 'general' || c.classLevel === classLevel)
    );
  }, [allChapters, subject, classLevel]);

  const activeThread = useMemo(
    () => threads.find((th) => th.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  // Hydrate local threads ONLY when storageKey changes, and cloud threads ONLY once per signed-in uid
  useEffect(() => {
    if (loadedStorageKeyRef.current !== storageKey) {
      loadedStorageKeyRef.current = storageKey;
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as AiConversationThread[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setThreads(parsed);
            setActiveThreadId(parsed[0].id);
          }
        } else {
          const fresh = createThread(classLevel, subject);
          setThreads([fresh]);
          setActiveThreadId(fresh.id);
        }
      } catch {
        // ignore storage parse failure
      }
    }

    const uid = authSession?.userId;
    if (uid && auth.currentUser?.emailVerified && cloudLoadedUidRef.current !== uid) {
      cloudLoadedUidRef.current = uid;
      loadConversationsCloud(uid)
        .then((loaded) => {
          if (loaded.length === 0) return;
          setThreads((prev) => {
            const byId = new Map<string, AiConversationThread>();
            prev.forEach((th) => byId.set(th.id, th));
            loaded.forEach((th) => {
              const normalized: AiConversationThread = {
                ...th,
                messages: th.messages.length > 0 ? th.messages : [WELCOME_MSG],
              };
              const existing = byId.get(normalized.id);
              if (!existing || normalized.updatedAt > existing.updatedAt) {
                byId.set(normalized.id, normalized);
              }
            });
            return Array.from(byId.values())
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
              .slice(0, 20);
          });
        })
        .catch(() => {});
    }
    if (!uid) {
      cloudLoadedUidRef.current = null;
    }
  }, [storageKey, authSession?.userId, classLevel, subject]);

  // Persist threads locally per user key
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(threads.slice(0, 20)));
    } catch {
      // ignore quota
    }
  }, [threads, storageKey]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeThread?.messages.length, loading]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  async function persistThreadToServer(thread: AiConversationThread) {
    if (!auth.currentUser?.emailVerified || !isOnline) return;
    try {
      await saveConversationCloud(auth.currentUser.uid, thread);
    } catch {
      // Non-fatal cloud sync
    }
  }

  function updateThreadById(
    targetId: string,
    updater: (prev: AiConversationThread) => AiConversationThread,
    syncServer = false
  ) {
    setThreads((prevThreads) =>
      prevThreads.map((th) => {
        if (th.id !== targetId) return th;
        const updated = updater(th);
        if (syncServer) {
          void persistThreadToServer(updated);
        }
        return updated;
      })
    );
  }

  function handleNewChat() {
    if (loading) return;
    const fresh = createThread(classLevel, subject);
    setThreads((prev) => [fresh, ...prev.slice(0, 19)]);
    setActiveThreadId(fresh.id);
    setErrorState(null);
    setStoppedNotice(false);
  }

  async function handleDeleteThread(threadId: string) {
    if (loading) return;
    if (auth.currentUser?.emailVerified && isOnline) {
      deleteConversationCloud(auth.currentUser.uid, threadId).catch(() => {});
    }
    setThreads((prev) => {
      const remaining = prev.filter((th) => th.id !== threadId);
      if (remaining.length === 0) {
        const fresh = createThread(classLevel, subject);
        setActiveThreadId(fresh.id);
        return [fresh];
      }
      if (activeThreadId === threadId) {
        setActiveThreadId(remaining[0].id);
      }
      return remaining;
    });
  }

  function handleClearCurrentChat() {
    if (loading) return;
    const targetId = activeThread.id;
    updateThreadById(
      targetId,
      (th) => ({
        ...th,
        title: 'New Study Session',
        messages: [WELCOME_MSG],
        updatedAt: new Date().toISOString(),
      }),
      true
    );
    setErrorState(null);
    setStoppedNotice(false);
  }

  function attachImageFile(file: File) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorState({ message: 'Please attach a PNG, JPG, or WEBP image.', retryPrompt: '' });
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setErrorState({ message: 'Image must be 4 MB or smaller.', retryPrompt: '' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImageAttachment({
        name: file.name || `screenshot-${Date.now()}.png`,
        mimeType: file.type,
        base64: String(reader.result || ''),
      });
      setErrorState(null);
    };
    reader.readAsDataURL(file);
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    attachImageFile(file);
    e.target.value = '';
  }

  function handlePasteImage(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const blob = items[i].getAsFile();
        if (blob) {
          e.preventDefault();
          attachImageFile(blob);
          break;
        }
      }
    }
  }

  function buildGroundingContext(query: string): { text: string; sourcesCount: number } {
    if (!includeNotes) return { text: '', sourcesCount: 0 };
    const qWords = tokenizeQuery(query);
    const parts: string[] = [];
    let sourcesCount = 0;

    // 1. Personal Student Notes
    const matchedNotes = findRelevantNotes(notes, qWords, subject);
    matchedNotes.forEach((n) => {
      sourcesCount += 1;
      parts.push(`Student Note "${n.title}" (${n.subject}, Class ${n.classLevel}):\n${n.content.slice(0, 750)}`);
    });

    // 2. Uploaded Admin Textbooks + extractedText / definitions
    const matchedBook = allTextbooks.find(
      (tb) => (classLevel === 'general' || tb.classLevel === classLevel) && tb.subject === subject
    );
    if (matchedBook) {
      sourcesCount += 1;
      const matchedDefs = matchedBook.definitions.filter((d) =>
        qWords.some((w) => `${d.term} ${d.definition}`.toLowerCase().includes(w))
      );
      const defText = matchedDefs
        .slice(0, 4)
        .map((d) => `- ${d.term}: ${d.definition}`)
        .join('\n');
      const extracted = extractMatchingSnippet(
        matchedBook.extractedText || matchedBook.extractedSnippet,
        qWords,
        750
      );
      parts.push(
        `STBB Textbook (${matchedBook.title}, Class ${matchedBook.classLevel}):\nChapters: ${matchedBook.chaptersList
          .slice(0, 10)
          .join(', ')}${defText ? `\nKey Definitions:\n${defText}` : ''}${
          extracted ? `\nUploaded Textbook PDF Excerpt:\n${extracted}` : ''
        }`
      );
    }

    // 3. Uploaded Notes PDFs (extractedText / extractedSnippet)
    const matchedPdfNotes = uploadedNotes
      .filter((un) => (classLevel === 'general' || un.classLevel === classLevel) && un.subject === subject)
      .map((un) => {
        const hay = `${un.title} ${un.chapter} ${un.extractedSnippet || ''} ${un.extractedText || ''}`.toLowerCase();
        let score = 0;
        for (const w of qWords) if (hay.includes(w)) score += 3;
        return { un, score };
      })
      .filter((x) => x.score >= 3 || (qWords.length === 0 && uploadedNotes.length > 0))
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    matchedPdfNotes.forEach(({ un }) => {
      sourcesCount += 1;
      const snippet = extractMatchingSnippet(un.extractedText || un.extractedSnippet, qWords, 650);
      parts.push(
        `Uploaded Study Notes PDF "${un.title}" (${un.chapter}):\n${snippet || un.description}`
      );
    });

    // 4. Syllabus Table of Specifications (ToS)
    if (subject !== 'general-science' && subject !== 'general-knowledge') {
      const tos = getSubjectTos(classLevel === '9' ? '9' : '10', subject as SubjectId);
      if (tos) {
        parts.push(
          `Estimated Practice ToS (not official — ${tos.boardAuthority}): Theory ${tos.theoryMarks} Marks + Practical ${tos.practicalMarks} Marks · ${tos.sectionA.detail}; ${tos.sectionB.detail}; ${tos.sectionC.detail}`
        );
      }
    }

    // 5. Solved Q&A & Formula Bank
    if (qWords.length > 0) {
      const matchedQa = allSolvedQa
        .filter((qa) => (classLevel === 'general' || qa.classLevel === classLevel) && qa.subject === subject)
        .map((qa) => {
          const hay = `${qa.chapterTitle} ${qa.question} ${qa.answer}`.toLowerCase();
          let score = qa.isBoardImportant ? 1 : 0;
          for (const w of qWords) if (hay.includes(w)) score += 3;
          return { qa, score };
        })
        .filter((x) => x.score >= 3)
        .sort((a, b) => b.score - a.score)
        .slice(0, 2);

      if (matchedQa.length > 0) {
        sourcesCount += matchedQa.length;
        parts.push(
          `Verified Solved Reference:\n${matchedQa
            .map((x) => `Q: ${x.qa.question}\nA: ${x.qa.answer.slice(0, 600)}`)
            .join('\n\n')}`
        );
      }

      const matchedFormulas = FORMULAS.filter((f) => {
        if (f.subject !== subject) return false;
        const hay = `${f.name} ${f.equation} ${f.plainDescription}`.toLowerCase();
        return qWords.some((w) => hay.includes(w));
      }).slice(0, 3);

      if (matchedFormulas.length > 0) {
        sourcesCount += matchedFormulas.length;
        parts.push(
          `Relevant Formulas:\n${matchedFormulas.map((f) => `- ${f.name}: ${f.equation} (${f.workedExample})`).join('\n')}`
        );
      }

      const matchedMcqs = allMcqs
        .filter((m) => (classLevel === 'general' || m.classLevel === classLevel) && m.subject === subject)
        .map((m) => {
          const hay = `${m.topic} ${m.question} ${m.options.join(' ')}`.toLowerCase();
          let score = 0;
          for (const w of qWords) if (hay.includes(w)) score += 3;
          return { m, score };
        })
        .filter((x) => x.score >= 3)
        .sort((a, b) => b.score - a.score)
        .slice(0, 2);

      if (matchedMcqs.length > 0) {
        parts.push(
          `Related Textbook MCQs:\n${matchedMcqs
            .map((x) => `- ${x.m.question} (Ans: ${x.m.options[x.m.correctIndex]})`)
            .join('\n')}`
        );
      }
    }

    return {
      text: parts.join('\n\n---\n\n').slice(0, 5600),
      sourcesCount,
    };
  }

  function handleStopGenerating() {
    userAbortedRef.current = true;
    abortRef.current?.abort();
  }

  async function sendPrompt(textOverride?: string, options?: { isRegenerate?: boolean; baseMessages?: ChatMessage[] }) {
    const rawQuery = (textOverride ?? input).trim();
    const attached = options?.isRegenerate ? lastAttachmentRef.current : imageAttachment;
    if ((!rawQuery && !attached) || loading) return;
    if (!options?.isRegenerate) {
      lastAttachmentRef.current = imageAttachment;
    }

    const targetThreadId = activeThread.id;
    const currentThreadTitle = activeThread.title;

    setActivePanel('chat');
    setErrorState(null);
    setStoppedNotice(false);
    setPrefillNotice('');
    userAbortedRef.current = false;

    const query =
      rawQuery ||
      `Solve and explain the question shown in the attached image step by step for Class ${classLevel === 'general' ? '9/10' : classLevel}.`;

    const baseMessages = options?.baseMessages ?? activeThread.messages;
    const userMsgId = `user-${Date.now()}`;

    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content: query,
      timestamp: new Date().toISOString(),
      ...(attached ? { imageName: attached.name } : {}),
    };

    if (attached) {
      setImagePreviews((prev) => ({ ...prev, [userMsgId]: attached.base64 }));
    }

    const messagesWithUser = options?.isRegenerate ? baseMessages : [...baseMessages, userMsg];
    const derivedTitle =
      currentThreadTitle === 'New Study Session'
        ? query.slice(0, 46) + (query.length > 46 ? '...' : '')
        : currentThreadTitle;

    updateThreadById(targetThreadId, (th) => ({
      ...th,
      title: derivedTitle,
      subject,
      classLevel,
      messages: messagesWithUser,
      updatedAt: new Date().toISOString(),
    }));

    if (!textOverride) setInput('');
    if (!options?.isRegenerate) setImageAttachment(null);
    setLoading(true);

    const grounding = buildGroundingContext(query);
    const assistantId = `ai-${Date.now()}`;
    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), 75_000);

    const historyPayload = messagesWithUser
      .filter((m) => m.id !== 'welcome-ai' && m.source !== 'error')
      .slice(-13, -1)
      .map((m) => ({ role: m.role, content: m.content }));

    const requestBody = (useStream: boolean) =>
      JSON.stringify({
        prompt: query,
        classLevel,
        subject,
        style,
        subMode,
        hintMode,
        language: replyLang,
        history: historyPayload,
        contextNotes: grounding.text,
        ...(attached ? { imageBase64: attached.base64, imageMimeType: attached.mimeType } : {}),
        stream: useStream,
      });

    const applyUnaryResult = (text: string) => {
      updateThreadById(
        targetThreadId,
        (th) => ({
          ...th,
          messages: [
            ...messagesWithUser,
            {
              id: assistantId,
              role: 'assistant',
              content: text,
              timestamp: new Date().toISOString(),
              source: 'gemini',
              usedNotesCount: grounding.sourcesCount,
            },
          ],
          updatedAt: new Date().toISOString(),
        }),
        true
      );
    };

    const applyOfflineFallback = (friendlyReason: string, unconfigured = false) => {
      const mappedStyle: AnswerStyle =
        style === 'short'
          ? 'short'
          : style === 'long'
          ? 'long'
          : style === 'mcq'
          ? 'mcq'
          : style === 'numerical'
          ? 'step-by-step'
          : 'simple';
      const offlineAnswer = runOfflineTutor({
        query,
        classLevel: classLevel === '10' ? '10' : '9',
        subject: academicSubject,
        style: mappedStyle,
        notes,
      });
      updateThreadById(
        targetThreadId,
        (th) => ({
          ...th,
          messages: [
            ...th.messages.filter((m) => m.id !== assistantId),
            {
              id: `offline-${Date.now()}`,
              role: 'assistant',
              content: `${friendlyReason}\n\n---\n\n**[Offline Syllabus Lookup — Demo / Built-in Notes]**\n\n${offlineAnswer}`,
              timestamp: new Date().toISOString(),
            },
          ],
          updatedAt: new Date().toISOString(),
        }),
        false
      );
      setErrorState({
        message: friendlyReason,
        retryPrompt: query,
        unconfigured,
      });
    };

    try {
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: requestBody(true),
      });

      if (!res.ok) {
        let unconfigured = res.status === 503;
        try {
          const errBody = await res.json();
          if (errBody?.aiUnconfigured) unconfigured = true;
        } catch {
          // ignore parse failures
        }
        const friendly = unconfigured
          ? 'The online AI tutor is not set up right now, so here is a helpful answer from the built-in offline syllabus lookup.'
          : 'The online AI tutor is busy or unavailable right now, so here is an answer from the built-in offline syllabus lookup.';
        applyOfflineFallback(friendly, unconfigured);
        window.clearTimeout(timeoutId);
        return;
      }

      if (res.body && res.headers.get('content-type')?.includes('text/event-stream')) {
        updateThreadById(targetThreadId, (th) => ({
          ...th,
          messages: [
            ...messagesWithUser,
            {
              id: assistantId,
              role: 'assistant',
              content: '',
              timestamp: new Date().toISOString(),
              source: 'gemini',
              usedNotesCount: grounding.sourcesCount,
            },
          ],
        }));

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';
        let streamError = '';

        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              if (!line.startsWith('data: ')) continue;
              const payload = line.slice(6).trim();
              if (payload === '[DONE]') break;
              try {
                const parsed = JSON.parse(payload);
                if (parsed.error) streamError = parsed.error;
                if (parsed.text) {
                  fullText += parsed.text;
                  const snapshot = fullText;
                  updateThreadById(targetThreadId, (th) => ({
                    ...th,
                    messages: th.messages.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m)),
                  }));
                }
              } catch {
                // ignore incomplete SSE chunk
              }
            }
          }
        } catch (streamReadErr: unknown) {
          if (userAbortedRef.current) {
            // Preserve partial streamed text cleanly without turning into error
            if (!fullText.trim()) {
              updateThreadById(targetThreadId, (th) => ({
                ...th,
                messages: th.messages.filter((m) => m.id !== assistantId),
              }));
            } else {
              updateThreadById(targetThreadId, (th) => ({ ...th, updatedAt: new Date().toISOString() }), true);
            }
            setStoppedNotice(true);
            window.clearTimeout(timeoutId);
            return;
          }

          if (!(streamReadErr instanceof DOMException && streamReadErr.name === 'AbortError') && !fullText.trim()) {
            const fallbackRes = await fetch('/api/ai/tutor', {
              method: 'POST',
              signal: controller.signal,
              headers: { 'Content-Type': 'application/json' },
              body: requestBody(false),
            });
            const fallbackData = await fallbackRes.json().catch(() => ({}));
            if (fallbackRes.ok && fallbackData?.text) {
              applyUnaryResult(fallbackData.text);
              window.clearTimeout(timeoutId);
              return;
            }
            streamError = fallbackData?.error || 'Stream interrupted before response completed.';
          } else if (!fullText.trim()) {
            throw streamReadErr;
          }
        }

        window.clearTimeout(timeoutId);

        if (userAbortedRef.current) {
          setStoppedNotice(true);
          if (fullText.trim()) {
            updateThreadById(targetThreadId, (th) => ({ ...th, updatedAt: new Date().toISOString() }), true);
          } else {
            updateThreadById(targetThreadId, (th) => ({
              ...th,
              messages: th.messages.filter((m) => m.id !== assistantId),
            }));
          }
          return;
        }

        if (streamError && !fullText.trim()) {
          updateThreadById(targetThreadId, (th) => ({
            ...th,
            messages: th.messages.filter((m) => m.id !== assistantId),
          }));
          setErrorState({ message: streamError, retryPrompt: query });
          return;
        }

        if (!fullText.trim()) {
          const fallbackRes = await fetch('/api/ai/tutor', {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: requestBody(false),
          });
          const fallbackData = await fallbackRes.json().catch(() => ({}));
          if (fallbackRes.ok && fallbackData?.text) {
            applyUnaryResult(fallbackData.text);
            return;
          }
          updateThreadById(targetThreadId, (th) => ({
            ...th,
            messages: th.messages.filter((m) => m.id !== assistantId),
          }));
          setErrorState({
            message: fallbackData?.error || 'No response text was received from Gemini AI. Please retry.',
            retryPrompt: query,
            unconfigured: fallbackRes.status === 503 || Boolean(fallbackData?.aiUnconfigured),
          });
          return;
        }

        updateThreadById(
          targetThreadId,
          (th) => ({
            ...th,
            updatedAt: new Date().toISOString(),
          }),
          true
        );
        return;
      }

      // Non-streaming JSON response
      const data = await res.json().catch(() => ({}));
      window.clearTimeout(timeoutId);
      if (!data.text) {
        setErrorState({ message: data.error || 'Empty AI response received.', retryPrompt: query });
        return;
      }
      applyUnaryResult(data.text);
    } catch (err: unknown) {
      window.clearTimeout(timeoutId);
      if (userAbortedRef.current) {
        setStoppedNotice(true);
        return;
      }
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (isAbort) {
        applyOfflineFallback(
          'The online AI tutor took too long to reply, so here is an answer from the built-in offline syllabus lookup.'
        );
        return;
      }
      try {
        const retryRes = await fetch('/api/ai/tutor', {
          method: 'POST',
          signal: AbortSignal.timeout(30_000),
          headers: { 'Content-Type': 'application/json' },
          body: requestBody(false),
        });
        const retryData = await retryRes.json().catch(() => ({}));
        if (retryRes.ok && retryData?.text) {
          applyUnaryResult(retryData.text);
          return;
        }
        const unconfigured = retryRes.status === 503 || Boolean(retryData?.aiUnconfigured);
        applyOfflineFallback(
          unconfigured
            ? 'The online AI tutor is not set up right now, so here is an answer from the built-in offline syllabus lookup.'
            : 'The online AI tutor is unavailable right now, so here is an answer from the built-in offline syllabus lookup.',
          unconfigured
        );
      } catch {
        applyOfflineFallback(
          'Could not connect to the online AI tutor (you may be offline). Here is an answer from the built-in offline syllabus lookup.'
        );
      }
    } finally {
      abortRef.current = null;
      userAbortedRef.current = false;
      setLoading(false);
    }
  }

  function handleRegenerate(assistantMsgIndex: number) {
    if (loading) return;
    const msgs = activeThread.messages;
    let userIdx = -1;
    for (let i = assistantMsgIndex - 1; i >= 0; i--) {
      if (msgs[i].role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx === -1) return;
    const promptToRetry = msgs[userIdx].content;
    const sliced = msgs.slice(0, userIdx + 1);
    void sendPrompt(promptToRetry, { isRegenerate: true, baseMessages: sliced });
  }

  function handleCopyMessage(msg: ChatMessage) {
    navigator.clipboard?.writeText(msg.content).catch(() => {});
    setCopiedId(msg.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  function handleFeedback(msgId: string, val: 'helpful' | 'not-helpful') {
    const targetId = activeThread.id;
    updateThreadById(
      targetId,
      (th) => ({
        ...th,
        messages: th.messages.map((m) =>
          m.id === msgId ? { ...m, feedback: m.feedback === val ? null : val } : m
        ),
      }),
      true
    );
  }

  function handleSaveToNotes(msg: ChatMessage) {
    const allowedSubjects: SubjectId[] = [
      'biology',
      'physics',
      'chemistry',
      'mathematics',
      'english',
      'computer-science',
      'urdu',
      'sindhi',
      'islamiat',
      'pakistan-studies',
    ];
    const validSubject: SubjectId = allowedSubjects.includes(subject as SubjectId)
      ? (subject as SubjectId)
      : 'biology';
    const firstLine = msg.content.split('\n').find((l) => l.trim().length > 0)?.replace(/^#+\s*/, '') || 'AI Study Answer';
    addNote({
      title: firstLine.slice(0, 72),
      subject: validSubject,
      classLevel: classLevel === '10' ? '10' : '9',
      chapter: 'AI Study Assistant',
      folder: 'AI Explanations',
      tags: ['AI Tutor', subject],
      content: msg.content,
    });
    setSavedNoteIds((prev) => new Set(prev).add(msg.id));
    pushNotification({
      title: 'Saved to Notes Library',
      message: `Saved "${firstLine.slice(0, 48)}" into your Notes Library.`,
      category: 'system',
    });
  }

  function handleSpeak(msg: ChatMessage) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleaned = msg.content.replace(/[#*`>$]/g, ' ').replace(/\s+/g, ' ').trim();
    const utter = new SpeechSynthesisUtterance(cleaned.slice(0, 1500));
    utter.lang = /[\u0600-\u06FF]/.test(cleaned) ? 'ur-PK' : 'en-US';
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  }

  const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const academicSubject: SubjectId = (
    [
      'biology',
      'physics',
      'chemistry',
      'mathematics',
      'english',
      'computer-science',
      'urdu',
      'sindhi',
      'islamiat',
      'pakistan-studies',
    ].includes(subject)
      ? subject
      : 'biology'
  ) as SubjectId;

  async function handleGenerateAiQuiz() {
    setQuizLoading(true);
    setQuizError('');
    setQuizSubmitted(false);
    setQuizAnswers({});
    setQuizPlannerSent(false);
    try {
      const targetClass: ClassLevel = classLevel === '10' ? '10' : '9';
      const chapName =
        quizChapterOrTopic.trim() ||
        subjectChapters[0]?.title ||
        `Core Sindh Board Class ${targetClass} ${academicSubject} Syllabus`;
      const res = await fetch('/api/ai/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          classLevel: targetClass,
          subject: academicSubject,
          chapterTitle: chapName,
          count: quizCount,
          difficulty: quizDifficulty === 'mixed' ? undefined : quizDifficulty,
          language: replyLang === 'auto' ? language : replyLang,
          weakTopics: focusWeakTopics ? detectedWeakTopics : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuizError(data.error || 'Could not generate AI quiz right now.');
        setQuizLoading(false);
        return;
      }
      const items: MCQQuestion[] = (Array.isArray(data.questions) ? data.questions : []).map(
        (
          item: {
            question?: string;
            options?: string[];
            correctIndex?: number;
            explanation?: string;
            topic?: string;
            difficulty?: string;
          },
          idx: number
        ) => ({
          id: `tutor-quiz-${Date.now()}-${idx}`,
          classLevel: targetClass,
          subject: academicSubject,
          chapterId: `${academicSubject}-${targetClass}-ai`,
          chapterTitle: chapName,
          topic: item.topic || 'AI Practice Topic',
          difficulty:
            item.difficulty === 'easy' || item.difficulty === 'hard' ? item.difficulty : 'medium',
          question: item.question || `Question ${idx + 1}`,
          options: [
            item.options?.[0] || 'Option A',
            item.options?.[1] || 'Option B',
            item.options?.[2] || 'Option C',
            item.options?.[3] || 'Option D',
          ],
          correctIndex: Math.min(3, Math.max(0, Number(item.correctIndex) || 0)),
          explanation: item.explanation || '',
        })
      );
      if (items.length === 0) {
        setQuizError('No quiz questions returned. Try a more specific chapter or topic.');
      } else {
        setGeneratedQuiz(items);
      }
    } catch {
      setQuizError('Network error while generating AI practice test.');
    }
    setQuizLoading(false);
  }

  function handleSubmitGeneratedQuiz() {
    if (generatedQuiz.length === 0 || quizSubmitted) return;
    setQuizSubmitted(true);
    let correct = 0;
    const missedIds: string[] = [];
    const weakSet = new Set<string>();
    generatedQuiz.forEach((q) => {
      if (quizAnswers[q.id] === q.correctIndex) {
        correct++;
      } else {
        missedIds.push(q.id);
        weakSet.add(q.topic);
      }
    });
    const pct = Math.round((correct / generatedQuiz.length) * 100);
    recordQuizAttempt({
      classLevel: classLevel === '10' ? '10' : '9',
      subject: academicSubject,
      totalQuestions: generatedQuiz.length,
      correctCount: correct,
      percentage: pct,
      durationSeconds: generatedQuiz.length * 25,
      timedMode: false,
      mode: 'topic',
      missedQuestionIds: missedIds,
      weakTopics: Array.from(weakSet),
      weakChapters: [generatedQuiz[0]?.chapterTitle || 'AI Custom Quiz'],
    });
  }

  function handleSendQuizMissedToPlanner() {
    const missed = generatedQuiz.filter((q) => quizAnswers[q.id] !== q.correctIndex);
    if (missed.length === 0) return;
    const due = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
    const topics = new Set<string>();
    missed.forEach((q) => {
      if (!topics.has(q.topic)) {
        topics.add(q.topic);
        addTask({
          title: `Revise ${q.topic} (${q.chapterTitle})`,
          subject: q.subject,
          dueDate: due,
          completed: false,
          priority: 'high',
          source: 'ai-plan',
          notes: q.explanation,
        });
      }
    });
    setQuizPlannerSent(true);
    pushNotification({
      title: 'AI Revision Tasks Added',
      message: `${topics.size} weak topic(s) scheduled in your Study Planner.`,
      category: 'planner',
    });
  }

  function handleDiagnoseWeakTopics() {
    const summaryList =
      detectedWeakTopics.length > 0
        ? detectedWeakTopics.join(', ')
        : `core Class ${classLevel === '10' ? '10' : '9'} ${academicSubject} board chapters`;
    void sendPrompt(
      `Based on my recent practice results, my weak topics include: ${summaryList}. Identify the top conceptual mistakes students make in these Sindh Board topics and give me a focused 3-step revision plan with 2 quick check questions.`
    );
  }

  function applyCapabilityPreset(preset: (typeof CAPABILITY_PRESETS)[number]) {
    setStyle(preset.style);
    setSubMode(preset.subMode);
    if (preset.id === 'check' && !input.trim()) {
      setInput('Check my Sindh Board answer and tell me where marks could be deducted:\nQuestion: \nMy Answer: ');
      window.setTimeout(() => composerRef.current?.focus(), 40);
    } else if (preset.id === 'lang' && !input.trim()) {
      setInput('Translate and explain grammar rules for: ');
      window.setTimeout(() => composerRef.current?.focus(), 40);
    } else if (preset.id === 'notes' && !input.trim()) {
      const ch = subjectChapters[0]?.title || subject;
      setInput(`Create a high-yield Sindh Board revision sheet (key formulas, definitions, diagrams, and likely short/long Qs) for ${ch}.`);
      window.setTimeout(() => composerRef.current?.focus(), 40);
    }
  }

  return (
    <div className="space-y-4">
      {!isOnline && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/40 bg-amber-500/12 px-4 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200"
        >
          {t('offlineAiNotice')}
        </div>
      )}
      {/* Mobile Controls Accordion Button */}
      <div className="lg:hidden flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-[#1E3554] dark:bg-[#12243A]">
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
            {TUTOR_SUBJECTS.find((s) => s.id === subject)?.label || subject} · Class {classLevel}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
            {hintMode ? 'Hint-First ON' : 'Direct Guide'} · {threads.length} chat(s)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileControlsOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-[#F8FAFC]"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#28C7F7]" />
          <span>Settings &amp; Chats</span>
          {mobileControlsOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left Rail: Selectors + Conversations + Prompts */}
        <aside className={`lg:col-span-4 space-y-4 ${mobileControlsOpen ? 'block' : 'hidden lg:block'}`}>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">{t('aiAssistant')}</h2>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium mb-1">Level</label>
                <select
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value as ClassLevel | 'general')}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="9">{t('class9')}</option>
                  <option value="10">{t('class10')}</option>
                  <option value="general">General / Open</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium mb-1">Language</label>
                <select
                  value={replyLang}
                  onChange={(e) => setReplyLang(e.target.value as ResponseLangOption)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="auto">Auto (EN / اردو / سنڌي)</option>
                  <option value="en">English</option>
                  <option value="ur">Urdu (اردو)</option>
                  <option value="roman-ur">Roman Urdu</option>
                  <option value="sd">Sindhi (سنڌي)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium mb-1">Subject / Domain</label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value as TutorSubjectId)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                {TUTOR_SUBJECTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium mb-1">Answer Format Mode</label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value as AnswerStyleOption)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="auto">Smart Auto-Adapt (Recommended)</option>
                <option value="simple">Simple Explanation</option>
                <option value="detailed">Detailed Explanation</option>
                <option value="board-exam">Board Exam Answer (BISE/BSEK)</option>
                <option value="short">Short Answer (Section B, 3–5 Marks)</option>
                <option value="long">Long Answer (Section C, 8–12 Marks)</option>
                <option value="mcq">MCQ Practice Set</option>
                <option value="numerical">Step-by-Step Numerical / Derivation</option>
                <option value="differences">Comparison / Differences Table</option>
                <option value="equations">Chemical Equations &amp; Moles</option>
                <option value="definitions">Definitions &amp; Fill in the Blanks</option>
                <option value="exam-prep">Most Important Board Questions</option>
                <option value="urdu">Urdu Explanation (اردو)</option>
                <option value="roman-urdu">Roman Urdu Explanation</option>
              </select>
            </div>

            <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-[#1E3554]">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={hintMode}
                  onChange={(e) => setHintMode(e.target.checked)}
                  className="rounded border-slate-300 text-purple-500"
                />
                <span className="inline-flex items-center gap-1">
                  <Lightbulb className="h-3.5 w-3.5 text-purple-500" />
                  <span>Hint-First Mode (guide before solving)</span>
                </span>
              </label>

              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeNotes}
                  onChange={(e) => setIncludeNotes(e.target.checked)}
                  className="rounded border-slate-300 text-[#28C7F7]"
                />
                <span>
                  Ground in Notes ({notes.length + uploadedNotes.length}), Textbooks &amp; ToS
                </span>
              </label>
            </div>
          </div>

          {/* Conversation Threads */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Conversations ({threads.length})
              </p>
              <button
                type="button"
                onClick={handleNewChat}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg bg-[#28C7F7] px-2.5 py-1 text-[11px] font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                <span>New Chat</span>
              </button>
            </div>

            <div className="max-h-40 overflow-y-auto space-y-1.5 pe-1">
              {threads.map((th) => {
                const active = th.id === activeThread.id;
                return (
                  <div
                    key={th.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                      active
                        ? 'border-[#28C7F7] bg-[#28C7F7]/10 text-sky-900 dark:text-[#F8FAFC]'
                        : 'border-slate-200 dark:border-[#1E3554] text-slate-600 dark:text-[#A8B7CA] hover:bg-slate-50 dark:hover:bg-[#0D1B2D]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (!loading) {
                          setActiveThreadId(th.id);
                          setErrorState(null);
                          setStoppedNotice(false);
                        }
                      }}
                      className="flex-1 truncate text-start font-medium"
                    >
                      {th.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteThread(th.id)}
                      className="text-slate-400 hover:text-rose-500 p-0.5"
                      title="Delete conversation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Weak-Topic Diagnosis Quick Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                <Target className="h-3.5 w-3.5 text-[#28C7F7]" />
                <span>Weak-Topic Radar</span>
              </p>
              <button
                type="button"
                onClick={() => setActivePanel('quiz')}
                className="text-[11px] font-bold text-sky-600 dark:text-[#28C7F7] hover:underline"
              >
                Open Quiz Lab
              </button>
            </div>
            {detectedWeakTopics.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {detectedWeakTopics.map((wt) => (
                  <button
                    key={wt}
                    type="button"
                    onClick={() => {
                      setQuizChapterOrTopic(wt);
                      setActivePanel('quiz');
                    }}
                    className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                  >
                    {wt}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                Complete quizzes or mock exams to track weak topics automatically, or generate a topic quiz anytime.
              </p>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={handleDiagnoseWeakTopics}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#28C7F7]/40 bg-[#28C7F7]/10 px-3 py-1.5 text-xs font-bold text-sky-800 dark:text-[#28C7F7] hover:bg-[#28C7F7]/20 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Recommend Revision Plan</span>
            </button>
          </div>

          {/* Suggested Prompts */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A] space-y-2">
            <p className="text-xs font-bold text-slate-900 dark:text-white">Try Asking Anything</p>
            <div className="space-y-1.5">
              {SUGGESTED_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={loading}
                  onClick={() => sendPrompt(p)}
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 text-start text-xs text-slate-700 dark:text-[#A8B7CA] hover:border-[#28C7F7] hover:bg-sky-50/50 dark:hover:bg-[#0D1B2D] transition-colors disabled:opacity-50"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Conversational Thread / AI Quiz Studio */}
        <div className="lg:col-span-8 flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#12243A] h-[78vh] min-h-[500px]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-[#1E3554] px-4 sm:px-5 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {activePanel === 'chat' ? activeThread.title : 'AI Practice Quiz & Weak-Topic Studio'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                {classLevel === 'general' ? 'Open Study' : `Class ${classLevel}`} · {subject.replace('-', ' ')}
                {authSession ? ' · Synced to Account' : ' · Local History'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#1E3554] p-0.5 bg-slate-50 dark:bg-[#0D1B2D]">
                <button
                  type="button"
                  onClick={() => setActivePanel('chat')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                    activePanel === 'chat'
                      ? 'bg-[#28C7F7] text-[#07111F]'
                      : 'text-slate-600 dark:text-[#A8B7CA]'
                  }`}
                >
                  <Bot className="h-3.5 w-3.5" />
                  <span>Tutor &amp; Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel('quiz')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                    activePanel === 'quiz'
                      ? 'bg-[#28C7F7] text-[#07111F]'
                      : 'text-slate-600 dark:text-[#A8B7CA]'
                  }`}
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  <span>AI Quiz Lab</span>
                </button>
              </div>
              {activePanel === 'chat' && (
                <button
                  type="button"
                  onClick={handleClearCurrentChat}
                  disabled={loading}
                  className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-[#A8B7CA] hover:bg-slate-50 dark:hover:bg-[#0D1B2D] disabled:opacity-50"
                >
                  Clear Chat
                </button>
              )}
            </div>
          </div>

          {/* Study Capability Presets Bar */}
          {activePanel === 'chat' && (
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50/70 px-4 py-2 dark:border-[#1E3554] dark:bg-[#0D1B2D]">
              {CAPABILITY_PRESETS.map((preset) => {
                const isSelected = subMode === preset.subMode && style === preset.style;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyCapabilityPreset(preset)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-purple-600 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-[#28C7F7] dark:border-[#1E3554] dark:bg-[#12243A] dark:text-[#A8B7CA]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          )}

          {activePanel === 'quiz' ? (
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Generate Custom Sindh Board Practice Quiz
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                      Uses selected Class ({classLevel === '10' ? '10' : '9'}), Subject ({academicSubject}), and Language ({replyLang}).
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold mb-1">Chapter or Topic Focus</label>
                    <input
                      type="text"
                      list="tutor-chapters-list"
                      value={quizChapterOrTopic}
                      onChange={(e) => setQuizChapterOrTopic(e.target.value)}
                      placeholder="Type a chapter or topic (or leave blank for core syllabus)..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                    />
                    <datalist id="tutor-chapters-list">
                      {subjectChapters.map((c) => (
                        <option key={c.id} value={c.title} />
                      ))}
                    </datalist>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Questions</label>
                      <select
                        value={quizCount}
                        onChange={(e) => setQuizCount(Number(e.target.value) as 3 | 5 | 10)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                      >
                        <option value={3}>3 MCQs</option>
                        <option value={5}>5 MCQs</option>
                        <option value={10}>10 MCQs</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold mb-1">Difficulty</label>
                      <select
                        value={quizDifficulty}
                        onChange={(e) => setQuizDifficulty(e.target.value as 'mixed' | 'easy' | 'medium' | 'hard')}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#12243A]"
                      >
                        <option value="mixed">Mixed</option>
                        <option value="easy">Easy</option>
                        <option value="medium">Medium</option>
                        <option value="hard">Hard</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={focusWeakTopics}
                      onChange={(e) => setFocusWeakTopics(e.target.checked)}
                      className="rounded border-slate-300 text-[#28C7F7]"
                    />
                    <span>
                      Prioritize my weak topics
                      {detectedWeakTopics.length > 0 ? ` (${detectedWeakTopics.slice(0, 3).join(', ')})` : ''}
                    </span>
                  </label>

                  <button
                    type="button"
                    disabled={quizLoading || !isOnline}
                    onClick={handleGenerateAiQuiz}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
                  >
                    {quizLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    <span>{quizLoading ? 'Generating Quiz...' : 'Generate AI Quiz'}</span>
                  </button>
                </div>

                {quizError && <p className="text-xs font-medium text-rose-500">{quizError}</p>}
              </div>

              {generatedQuiz.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1E3554] p-8 text-center text-xs text-slate-500 dark:text-[#A8B7CA]">
                  Choose a chapter or topic above and click <strong>Generate AI Quiz</strong> to take an interactive Sindh Board MCQ practice test right here.
                </div>
              ) : (
                <div className="space-y-4">
                  {quizSubmitted && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Award className="h-7 w-7 text-emerald-400" />
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                            Score: {generatedQuiz.filter((q) => quizAnswers[q.id] === q.correctIndex).length} / {generatedQuiz.length} (
                            {Math.round(
                              (generatedQuiz.filter((q) => quizAnswers[q.id] === q.correctIndex).length /
                                generatedQuiz.length) *
                                100
                            )}
                            %)
                          </p>
                          <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                            Saved to your Practice History &amp; Weak-Topic Radar.
                          </p>
                        </div>
                      </div>
                      {generatedQuiz.some((q) => quizAnswers[q.id] !== q.correctIndex) && (
                        <button
                          type="button"
                          disabled={quizPlannerSent}
                          onClick={handleSendQuizMissedToPlanner}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-60"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          <span>{quizPlannerSent ? 'Added to Study Planner' : 'Send Missed Topics to Planner'}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {generatedQuiz.map((q, qIdx) => {
                    const chosen = quizAnswers[q.id];
                    return (
                      <div
                        key={q.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                          <span>{q.topic}</span>
                          <span className="capitalize">{q.difficulty}</span>
                        </div>
                        <p dir="auto" className="text-sm font-bold text-slate-900 dark:text-white">
                          {qIdx + 1}. {q.question}
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {q.options.map((opt, optIdx) => {
                            const isSelected = chosen === optIdx;
                            const isCorrect = q.correctIndex === optIdx;
                            let optCls =
                              'border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#12243A] hover:border-[#28C7F7]';
                            if (quizSubmitted) {
                              if (isCorrect) {
                                optCls = 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
                              } else if (isSelected) {
                                optCls = 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                              }
                            } else if (isSelected) {
                              optCls = 'border-[#28C7F7] bg-[#28C7F7]/15 text-sky-900 dark:text-[#F8FAFC]';
                            }
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                disabled={quizSubmitted}
                                onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                                className={`flex items-center justify-between rounded-lg border px-3 py-2 text-start text-xs font-medium ${optCls}`}
                              >
                                <span dir="auto">
                                  <strong className="font-mono me-1.5">{String.fromCharCode(65 + optIdx)}.</strong>
                                  {opt}
                                </span>
                                {quizSubmitted && isCorrect && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                                {quizSubmitted && isSelected && !isCorrect && <XCircle className="h-3.5 w-3.5 text-rose-500 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                        {quizSubmitted && q.explanation && (
                          <p dir="auto" className="text-xs text-slate-600 dark:text-[#A8B7CA] pt-1">
                            <strong>Explanation:</strong> {q.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}

                  {!quizSubmitted && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSubmitGeneratedQuiz}
                        className="rounded-lg bg-[#28C7F7] px-5 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
                      >
                        Submit AI Quiz &amp; View Score
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                {activeThread.messages.map((msg, idx) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#28C7F7] text-[#07111F]">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}

                    <div
                      className={`max-w-[88%] sm:max-w-[82%] min-w-0 break-words rounded-2xl px-4 py-3 text-sm ${
                        msg.role === 'user'
                          ? 'bg-[#28C7F7] text-[#07111F] font-medium'
                          : 'border border-slate-200 bg-slate-50 text-slate-800 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]'
                      }`}
                    >
                      {msg.imageName && (
                        <div className="mb-2 space-y-1.5">
                          {imagePreviews[msg.id] && (
                            <img
                              src={imagePreviews[msg.id]}
                              alt={msg.imageName}
                              className="max-h-44 rounded-lg border border-black/10 object-contain bg-white/60"
                            />
                          )}
                          <p className="text-[11px] font-semibold opacity-80">Attached Image: {msg.imageName}</p>
                        </div>
                      )}

                      {msg.role === 'user' ? (
                        <p dir="auto" className="whitespace-pre-wrap leading-relaxed">
                          {msg.content}
                        </p>
                      ) : msg.content ? (
                        <RichMessageRenderer content={msg.content} />
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-[#A8B7CA]">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#28C7F7]" />
                          <span>Generating answer...</span>
                        </div>
                      )}

                      {msg.role === 'assistant' && msg.id !== 'welcome-ai' && msg.content && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 dark:border-[#1E3554] pt-2 text-[11px] text-slate-500 dark:text-[#A8B7CA]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg)}
                              className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-200/60 dark:hover:bg-[#12243A]"
                            >
                              {copiedId === msg.id ? <Check className="h-3 w-3 text-[#22C55E]" /> : <Copy className="h-3 w-3" />}
                              <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => handleRegenerate(idx)}
                              className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-200/60 dark:hover:bg-[#12243A] disabled:opacity-40"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>Regenerate</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveToNotes(msg)}
                              className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-200/60 dark:hover:bg-[#12243A]"
                            >
                              <BookmarkPlus className="h-3 w-3" />
                              <span>{savedNoteIds.has(msg.id) ? 'Saved Note' : 'Save to Notes'}</span>
                            </button>
                            {speechSupported && (
                              <button
                                type="button"
                                onClick={() => handleSpeak(msg)}
                                className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-slate-200/60 dark:hover:bg-[#12243A]"
                              >
                                {speakingId === msg.id ? <VolumeX className="h-3 w-3 text-[#28C7F7]" /> : <Volume2 className="h-3 w-3" />}
                                <span>{speakingId === msg.id ? 'Stop' : 'Listen'}</span>
                              </button>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5">
                            {typeof msg.usedNotesCount === 'number' && msg.usedNotesCount > 0 && (
                              <span className="font-medium text-sky-700 dark:text-[#28C7F7]">
                                Grounded in {msg.usedNotesCount} source(s)
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleFeedback(msg.id, 'helpful')}
                              className={`rounded p-1 hover:bg-slate-200/60 dark:hover:bg-[#12243A] ${
                                msg.feedback === 'helpful' ? 'text-[#22C55E]' : ''
                              }`}
                              aria-label="Helpful"
                            >
                              <ThumbsUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFeedback(msg.id, 'not-helpful')}
                              className={`rounded p-1 hover:bg-slate-200/60 dark:hover:bg-[#12243A] ${
                                msg.feedback === 'not-helpful' ? 'text-[#EF4444]' : ''
                              }`}
                              aria-label="Not helpful"
                            >
                              <ThumbsDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {msg.role === 'user' && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <User className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))}

                {stoppedNotice && (
                  <p className="text-center text-[11px] font-medium text-slate-500 dark:text-[#A8B7CA]">
                    Generation stopped. Your partial answer has been preserved above.
                  </p>
                )}

                {errorState && (
                  <div
                    className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                      errorState.unconfigured
                        ? 'border-amber-500/40 bg-amber-50 dark:bg-amber-950/25'
                        : 'border-rose-500/40 bg-rose-50 dark:bg-rose-950/30'
                    }`}
                  >
                    <div
                      className={`flex items-start gap-2.5 text-xs ${
                        errorState.unconfigured
                          ? 'text-amber-800 dark:text-amber-200'
                          : 'text-rose-700 dark:text-rose-200'
                      }`}
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          {errorState.unconfigured ? 'AI Tutor Temporarily Unavailable' : 'AI Request Notice'}
                        </p>
                        <p>{errorState.message}</p>
                      </div>
                    </div>
                    {errorState.retryPrompt && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const targetThreadId = activeThread.id;
                            const mappedStyle: AnswerStyle =
                              style === 'short'
                                ? 'short'
                                : style === 'long'
                                ? 'long'
                                : style === 'mcq'
                                ? 'mcq'
                                : style === 'numerical'
                                ? 'step-by-step'
                                : 'simple';
                            const offlineRes = runOfflineTutor({
                              query: errorState.retryPrompt,
                              classLevel: classLevel === '10' ? '10' : '9',
                              subject: academicSubject,
                              style: mappedStyle,
                              notes,
                            });
                            setErrorState(null);
                            updateThreadById(
                              targetThreadId,
                              (th) => ({
                                ...th,
                                messages: [
                                  ...th.messages,
                                  {
                                    id: `syllabus-${Date.now()}`,
                                    role: 'assistant',
                                    content: `**[Built-in Sindh Board Syllabus Archive — Local Lookup]**\n\n${offlineRes}`,
                                    timestamp: new Date().toISOString(),
                                  },
                                ],
                                updatedAt: new Date().toISOString(),
                              }),
                              false
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]"
                        >
                          <BookOpen className="h-3.5 w-3.5 text-[#28C7F7]" />
                          <span>Search Built-in Syllabus</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => sendPrompt(errorState.retryPrompt, { isRegenerate: true, baseMessages: activeThread.messages })}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Retry AI</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div ref={scrollEndRef} />
              </div>

              {/* Input Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendPrompt();
                }}
                className="border-t border-slate-200 dark:border-[#1E3554] p-3.5 space-y-2"
              >
                {prefillNotice && (
                  <div className="flex items-center justify-between rounded-lg bg-purple-500/10 px-3 py-1.5 text-[11px] font-medium text-purple-700 dark:text-purple-300">
                    <span>{prefillNotice}</span>
                    <button type="button" onClick={() => setPrefillNotice('')}>
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {imageAttachment && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={imageAttachment.base64}
                        alt={imageAttachment.name}
                        className="h-10 w-10 rounded-md object-cover border border-slate-200 dark:border-[#1E3554] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{imageAttachment.name}</p>
                        <div className="flex flex-wrap gap-1.5 mt-0.5">
                          <button
                            type="button"
                            onClick={() => sendPrompt('Solve the question shown in this attached image step by step.')}
                            className="text-[10px] font-bold text-sky-600 dark:text-[#28C7F7] hover:underline"
                          >
                            Solve Step-by-Step
                          </button>
                          <span className="text-slate-400">·</span>
                          <button
                            type="button"
                            onClick={() => sendPrompt('Check my handwritten answer in this image and point out any mistakes.')}
                            className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                          >
                            Check My Answer
                          </button>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setImageAttachment(null)}
                      className="text-slate-400 hover:text-rose-500"
                      aria-label="Remove image"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageSelect}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach textbook photo or question screenshot"
                    className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-600 hover:bg-slate-100 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#A8B7CA] disabled:opacity-50"
                  >
                    <ImagePlus className="h-4 w-4" />
                  </button>

                  <textarea
                    ref={composerRef}
                    dir="auto"
                    rows={2}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onPaste={handlePasteImage}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void sendPrompt();
                      }
                    }}
                    placeholder={
                      imageAttachment
                        ? 'Optional note about this image, or press Send directly...'
                        : hintMode
                        ? 'Ask a question (Hint-First Mode will guide you step-by-step first)...'
                        : t('askAiPlaceholder')
                    }
                    className="flex-1 min-w-0 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC] focus:border-[#28C7F7] focus:outline-none"
                  />

                  {loading ? (
                    <button
                      type="button"
                      onClick={handleStopGenerating}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-500"
                    >
                      <Square className="h-3.5 w-3.5" />
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim() && !imageAttachment}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#28C7F7] px-4 py-2.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">{t('sendMessage')}</span>
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 dark:text-[#A8B7CA]">
                  Enter to send · Shift+Enter for new line · English, اردو, Roman Urdu &amp; سنڌي supported
                </p>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
