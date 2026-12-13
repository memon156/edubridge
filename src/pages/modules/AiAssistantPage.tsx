import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Bot,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  User,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { RichMessageRenderer } from '../../components/RichMessageRenderer';
import { useEdu } from '../../context/EduContext';
import type {
  AiConversationThread,
  ChatMessage,
  ClassLevel,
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
type ResponseLangOption = 'auto' | 'en' | 'ur' | 'roman-ur';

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

const SUGGESTED_PROMPTS = [
  'Give most important Sindh Board Class 9 Bio Ch 1 short & long questions.',
  'Compare Prokaryotic vs Eukaryotic cells and Breathing vs Respiration in a table.',
  'Derive the 2nd and 3rd Equations of Motion step by step.',
  'Balance NH₃ + O₂ → NO + H₂O and find moles in 40 g of H₂SO₄.',
  'Solve Physics numerical: Find force when mass is 4 kg and acceleration is 3 m/s².',
  'Explain Rutherford gold-foil experiment and Bohr postulates in Urdu / Roman Urdu.',
];

const WELCOME_MSG: ChatMessage = {
  id: 'welcome-ai',
  role: 'assistant',
  content:
    'Ask any **Sindh Board Class 9 & 10** question or general topic: MCQs, short & long answers, comparison tables, definitions, fill-in-the-blanks, balanced equations, moles, derivations, or numericals.',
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

function findRelevantNotes(notes: StudentNote[], query: string, subject: TutorSubjectId): StudentNote[] {
  const words = query
    .toLowerCase()
    .split(/[^a-z0-9\u0600-\u06FF]+/i)
    .filter((w) => w.length >= 3);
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
    allTextbooks,
    allSolvedQa,
    allMcqs,
    addNote,
    aiConfigured,
    isOnline,
    authSession,
    pushNotification,
  } = useEdu();

  const storageKey = useMemo(
    () => `edubridge_ai_threads_${authSession?.userId || 'guest'}`,
    [authSession?.userId]
  );

  const [classLevel, setClassLevel] = useState<ClassLevel | 'general'>(profile.classLevel);
  const [subject, setSubject] = useState<TutorSubjectId>('biology');
  const [style, setStyle] = useState<AnswerStyleOption>('auto');
  const [replyLang, setReplyLang] = useState<ResponseLangOption>(language === 'ur' ? 'ur' : 'auto');
  const [includeNotes, setIncludeNotes] = useState(true);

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
  const [loading, setLoading] = useState(false);
  const [errorState, setErrorState] = useState<{ message: string; retryPrompt: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNoteIds, setSavedNoteIds] = useState<Set<string>>(new Set());
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeThread = useMemo(
    () => threads.find((th) => th.id === activeThreadId) || threads[0],
    [threads, activeThreadId]
  );

  // Reload local threads when user switches sign-in account, and fetch persisted server threads
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as AiConversationThread[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setThreads(parsed);
          setActiveThreadId(parsed[0].id);
        }
      } else {
        const fresh = createThread(profile.classLevel, 'biology');
        setThreads([fresh]);
        setActiveThreadId(fresh.id);
      }
    } catch {
      // ignore
    }

    if (authSession) {
      const headers: Record<string, string> = {};
      if (authSession.token) headers.Authorization = `Bearer ${authSession.token}`;
      fetch('/api/student/conversations', { credentials: 'include', headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.conversations) && data.conversations.length > 0) {
            const loaded: AiConversationThread[] = data.conversations.map(
              (c: {
                id: string;
                title: string;
                subject: TutorSubjectId;
                classLevel: ClassLevel | 'general';
                messages: Array<{ role: 'user' | 'assistant'; content: string; createdAt?: string; source?: 'gemini' | 'error' }>;
                updatedAt: string;
              }) => ({
                id: c.id,
                title: c.title,
                subject: c.subject || 'biology',
                classLevel: c.classLevel || '9',
                updatedAt: c.updatedAt,
                messages:
                  c.messages.length > 0
                    ? c.messages.map((m, idx) => ({
                        id: `${c.id}-m-${idx}`,
                        role: m.role,
                        content: m.content,
                        timestamp: m.createdAt || c.updatedAt,
                        source: m.source || 'gemini',
                      }))
                    : [WELCOME_MSG],
              })
            );
            setThreads(loaded);
            setActiveThreadId(loaded[0].id);
          }
        })
        .catch(() => {});
    }
  }, [storageKey, authSession, profile.classLevel]);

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

  // Stop speech on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  async function persistThreadToServer(thread: AiConversationThread) {
    if (!authSession || !isOnline) return;
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'EduBridge',
      };
      if (authSession.token) headers.Authorization = `Bearer ${authSession.token}`;
      await fetch('/api/student/conversations', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          id: thread.id,
          title: thread.title,
          subject: thread.subject,
          classLevel: thread.classLevel,
          messages: thread.messages
            .filter((m) => m.id !== 'welcome-ai')
            .map((m) => ({
              role: m.role,
              content: m.content,
              createdAt: m.timestamp,
              source: m.source,
            })),
        }),
      });
    } catch {
      // Non-fatal server sync
    }
  }

  function updateActiveThread(updater: (prev: AiConversationThread) => AiConversationThread, syncServer = false) {
    setThreads((prevThreads) =>
      prevThreads.map((th) => {
        if (th.id !== activeThread.id) return th;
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
  }

  async function handleDeleteThread(threadId: string) {
    if (loading) return;
    if (authSession && isOnline) {
      const headers: Record<string, string> = { 'X-Requested-With': 'EduBridge' };
      if (authSession.token) headers.Authorization = `Bearer ${authSession.token}`;
      fetch(`/api/student/conversations/${encodeURIComponent(threadId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers,
      }).catch(() => {});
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
    updateActiveThread(
      (th) => ({
        ...th,
        title: 'New Study Session',
        messages: [WELCOME_MSG],
        updatedAt: new Date().toISOString(),
      }),
      true
    );
    setErrorState(null);
  }

  function handleImageSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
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
        name: file.name,
        mimeType: file.type,
        base64: String(reader.result || ''),
      });
      setErrorState(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function sendPrompt(textOverride?: string, options?: { isRegenerate?: boolean; baseMessages?: ChatMessage[] }) {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;

    setErrorState(null);

    const baseMessages = options?.baseMessages ?? activeThread.messages;
    const attached = options?.isRegenerate ? null : imageAttachment;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toISOString(),
      ...(attached ? { imageName: attached.name } : {}),
    };

    const messagesWithUser = options?.isRegenerate ? baseMessages : [...baseMessages, userMsg];
    const derivedTitle =
      activeThread.title === 'New Study Session'
        ? query.slice(0, 46) + (query.length > 46 ? '...' : '')
        : activeThread.title;

    updateActiveThread((th) => ({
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

    const matchedNotes = includeNotes ? findRelevantNotes(notes, query, subject) : [];
    const noteContextParts = matchedNotes.map(
      (n) => `Note Title: "${n.title}" (${n.subject}, Class ${n.classLevel})\nContent: ${n.content}`
    );

    if (includeNotes) {
      const qWords = query
        .toLowerCase()
        .split(/[^a-z0-9\u0600-\u06FF]+/i)
        .filter((w) => w.length >= 3);
      const matchedBook = allTextbooks.find(
        (tb) =>
          (classLevel === 'general' || tb.classLevel === classLevel) &&
          tb.subject === subject
      );
      if (matchedBook) {
        const matchedDefs = matchedBook.definitions.filter((d) =>
          qWords.some((w) => `${d.term} ${d.definition}`.toLowerCase().includes(w))
        );
        const defText = matchedDefs
          .slice(0, 4)
          .map((d) => `- ${d.term}: ${d.definition}`)
          .join('\n');
        noteContextParts.push(
          `Textbook Reference (${matchedBook.title}, Class ${matchedBook.classLevel}):\nChapters: ${matchedBook.chaptersList
            .slice(0, 10)
            .join(', ')}${defText ? `\nKey Definitions:\n${defText}` : ''}`
        );
      }

      if (qWords.length > 0) {
        const matchedQa = allSolvedQa
          .filter((qa) => (classLevel === 'general' || qa.classLevel === classLevel) && qa.subject === subject)
          .map((qa) => {
            const hay = `${qa.chapterTitle} ${qa.question} ${qa.answer}`.toLowerCase();
            let score = qa.isBoardImportant ? 1 : 0;
            for (const w of qWords) {
              if (hay.includes(w)) score += 3;
            }
            return { qa, score };
          })
          .filter((x) => x.score >= 3)
          .sort((a, b) => b.score - a.score)
          .slice(0, 2);

        if (matchedQa.length > 0) {
          noteContextParts.push(
            `Solved Textbook Reference:\n${matchedQa
              .map((x) => `Q: ${x.qa.question}\nA: ${x.qa.answer.slice(0, 750)}`)
              .join('\n\n')}`
          );
        }

        const matchedMcqs = allMcqs
          .filter((m) => (classLevel === 'general' || m.classLevel === classLevel) && m.subject === subject)
          .map((m) => {
            const hay = `${m.topic} ${m.question} ${m.options.join(' ')}`.toLowerCase();
            let score = 0;
            for (const w of qWords) {
              if (hay.includes(w)) score += 3;
            }
            return { m, score };
          })
          .filter((x) => x.score >= 3)
          .sort((a, b) => b.score - a.score)
          .slice(0, 2);

        if (matchedMcqs.length > 0) {
          noteContextParts.push(
            `Related Textbook MCQs:\n${matchedMcqs
              .map((x) => `- ${x.m.question} (Ans: ${x.m.options[x.m.correctIndex]})`)
              .join('\n')}`
          );
        }
      }
    }

    const contextNotesText = noteContextParts.join('\n\n---\n\n');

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
        language: replyLang,
        history: historyPayload,
        contextNotes: contextNotesText,
        ...(attached ? { imageBase64: attached.base64, imageMimeType: attached.mimeType } : {}),
        stream: useStream,
      });

    const applyUnaryResult = (text: string) => {
      updateActiveThread(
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
              usedNotesCount: matchedNotes.length,
            },
          ],
          updatedAt: new Date().toISOString(),
        }),
        true
      );
    };

    try {
      const res = await fetch('/api/ai/tutor', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: requestBody(true),
      });

      if (!res.ok) {
        let errMsg = `AI service returned status ${res.status}.`;
        try {
          const errBody = await res.json();
          if (errBody?.error) errMsg = errBody.error;
        } catch {
          // ignore
        }
        setErrorState({ message: errMsg, retryPrompt: query });
        window.clearTimeout(timeoutId);
        return;
      }

      if (res.body && res.headers.get('content-type')?.includes('text/event-stream')) {
        updateActiveThread((th) => ({
          ...th,
          messages: [
            ...messagesWithUser,
            {
              id: assistantId,
              role: 'assistant',
              content: '',
              timestamp: new Date().toISOString(),
              source: 'gemini',
              usedNotesCount: matchedNotes.length,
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
                if (parsed.error) {
                  streamError = parsed.error;
                }
                if (parsed.text) {
                  fullText += parsed.text;
                  updateActiveThread((th) => ({
                    ...th,
                    messages: th.messages.map((m) => (m.id === assistantId ? { ...m, content: fullText } : m)),
                  }));
                }
              } catch {
                // ignore incomplete SSE chunk
              }
            }
          }
        } catch (streamReadErr: unknown) {
          // If stream dropped mid-transport without user abort, fallback cleanly to unary JSON mode
          if (!(streamReadErr instanceof DOMException && streamReadErr.name === 'AbortError') && !fullText.trim()) {
            const fallbackRes = await fetch('/api/ai/tutor', {
              method: 'POST',
              signal: controller.signal,
              headers: { 'Content-Type': 'application/json' },
              body: requestBody(false),
            });
            const fallbackData = await fallbackRes.json();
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

        if (streamError && !fullText.trim()) {
          updateActiveThread((th) => ({
            ...th,
            messages: th.messages.filter((m) => m.id !== assistantId),
          }));
          setErrorState({ message: streamError, retryPrompt: query });
          return;
        }

        if (!fullText.trim()) {
          // Try unary JSON request once if SSE closed empty
          const fallbackRes = await fetch('/api/ai/tutor', {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: requestBody(false),
          });
          const fallbackData = await fallbackRes.json();
          if (fallbackRes.ok && fallbackData?.text) {
            applyUnaryResult(fallbackData.text);
            return;
          }
          updateActiveThread((th) => ({
            ...th,
            messages: th.messages.filter((m) => m.id !== assistantId),
          }));
          setErrorState({
            message: fallbackData?.error || 'No response text was received from Gemini AI. Please retry.',
            retryPrompt: query,
          });
          return;
        }

        updateActiveThread(
          (th) => ({
            ...th,
            updatedAt: new Date().toISOString(),
          }),
          true
        );
        return;
      }

      // Non-streaming JSON response
      const data = await res.json();
      window.clearTimeout(timeoutId);
      if (!data.text) {
        setErrorState({ message: data.error || 'Empty AI response received.', retryPrompt: query });
        return;
      }
      applyUnaryResult(data.text);
    } catch (err: unknown) {
      window.clearTimeout(timeoutId);
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (isAbort) {
        setErrorState({
          message: 'Generation stopped or timed out. Click Retry to ask again.',
          retryPrompt: query,
        });
        return;
      }
      // Automatic non-streaming fallback if initial streaming fetch failed due to proxy/HTTP2 transport
      try {
        const retryRes = await fetch('/api/ai/tutor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestBody(false),
        });
        const retryData = await retryRes.json();
        if (retryRes.ok && retryData?.text) {
          applyUnaryResult(retryData.text);
          return;
        }
        setErrorState({
          message: retryData?.error || 'Unable to complete the AI request right now. Please click Retry.',
          retryPrompt: query,
        });
      } catch (fallbackErr: unknown) {
        const detail = fallbackErr instanceof Error ? fallbackErr.message : '';
        setErrorState({
          message: `Unable to reach the Study Assistant server${detail ? ` (${detail})` : ''}. Please click Retry.`,
          retryPrompt: query,
        });
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  }

  function handleRegenerate(assistantMsgIndex: number) {
    if (loading) return;
    const msgs = activeThread.messages;
    // Find nearest preceding user message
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
    updateActiveThread(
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

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left Rail: Selectors + Conversations + Prompts */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">{t('aiAssistant')}</h2>
            <span className="inline-flex items-center gap-1 text-xs font-semibold">
              {isOnline && aiConfigured ? (
                <span className="inline-flex items-center gap-1 text-sky-600 dark:text-[#28C7F7]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Gemini Live</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>{!isOnline ? 'Offline' : 'Unavailable'}</span>
                </span>
              )}
            </span>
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
                <option value="auto">Auto (EN / اردو / Roman)</option>
                <option value="en">English</option>
                <option value="ur">Urdu (اردو)</option>
                <option value="roman-ur">Roman Urdu</option>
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
              <option value="simple">1. Simple Explanation</option>
              <option value="detailed">2. Detailed Explanation</option>
              <option value="board-exam">3. Board Exam Answer (BISE/BSEK)</option>
              <option value="short">4. Short Answer (Section B, 3–4 Marks)</option>
              <option value="long">5. Long Answer (Section C, 6–10 Marks)</option>
              <option value="mcq">6. MCQ Practice Set</option>
              <option value="numerical">7. Step-by-Step Numerical / Derivation</option>
              <option value="differences">8. Comparison / Differences Table</option>
              <option value="equations">9. Chemical Equations &amp; Moles</option>
              <option value="definitions">10. Definitions &amp; Fill in the Blanks</option>
              <option value="exam-prep">11. Most Important Board Questions</option>
              <option value="urdu">12. Urdu Explanation (اردو)</option>
              <option value="roman-urdu">13. Roman Urdu Explanation</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={includeNotes}
              onChange={(e) => setIncludeNotes(e.target.checked)}
              className="rounded border-slate-300 text-[#28C7F7]"
            />
            <span>Ground with my Notes ({notes.length}) &amp; STBB Textbooks</span>
          </label>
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

      {/* Main Conversational Thread */}
      <div className="lg:col-span-8 flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-[#1E3554] dark:bg-[#12243A] h-[78vh] min-h-[540px]">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-[#1E3554] px-5 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{activeThread.title}</p>
            <p className="text-[11px] text-slate-500 dark:text-[#A8B7CA]">
              {classLevel === 'general' ? 'Open Study' : `Class ${classLevel}`} · {subject.replace('-', ' ')}
              {authSession ? ' · Synced to Account' : ' · Local History'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClearCurrentChat}
              disabled={loading}
              className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-[#A8B7CA] hover:bg-slate-50 dark:hover:bg-[#0D1B2D] disabled:opacity-50"
            >
              Clear Chat
            </button>
          </div>
        </div>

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
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm ${
                  msg.role === 'user'
                    ? 'bg-[#28C7F7] text-[#07111F] font-medium'
                    : 'border border-slate-200 bg-slate-50 text-slate-800 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC]'
                }`}
              >
                {msg.imageName && (
                  <p className="mb-1.5 text-[11px] font-semibold opacity-80">Attached Image: {msg.imageName}</p>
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
                    <span>Generating answer with Gemini AI...</span>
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
                          +{msg.usedNotesCount} Note(s)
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

          {errorState && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-50 p-4 dark:bg-rose-950/30 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">AI Request Failed</p>
                  <p>{errorState.message}</p>
                </div>
              </div>
              {errorState.retryPrompt && (
                <button
                  type="button"
                  onClick={() => sendPrompt(errorState.retryPrompt, { isRegenerate: true, baseMessages: activeThread.messages })}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt();
          }}
          className="border-t border-slate-200 dark:border-[#1E3554] p-3.5 space-y-2"
        >
          {imageAttachment && (
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]">
              <span className="truncate font-medium">Attached Image: {imageAttachment.name}</span>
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
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void sendPrompt();
                }
              }}
              placeholder={t('askAiPlaceholder')}
              className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#F8FAFC] focus:border-[#28C7F7] focus:outline-none"
            />

            {loading ? (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-500"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#28C7F7] px-4 py-2.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">{t('sendMessage')}</span>
              </button>
            )}
          </div>
          <p className="text-[10px] text-slate-400 dark:text-[#A8B7CA]">
            Press Enter to send · Shift+Enter for new line · Supports English, اردو, and Roman Urdu
          </p>
        </form>
      </div>
    </div>
  );
};

