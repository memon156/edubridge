import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Atom,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Layers,
  Lock,
  LogIn,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { AdminPdfUploadQueuePanel } from '../../components/AdminPdfUploadQueuePanel';
import { AdminSyllabusFreshnessPanel } from '../../components/AdminSyllabusFreshnessPanel';
import { AdminExamBuilderPanel } from '../../components/admin/AdminExamBuilderPanel';
import { AdminQuestionBankPanel } from '../../components/admin/AdminQuestionBankPanel';
import { AdminBulkImportPanel } from '../../components/admin/AdminBulkImportPanel';
import { AdminStorageHealthPanel } from '../../components/admin/AdminStorageHealthPanel';
import { AdminSystemStatusCard } from '../../components/admin/AdminSystemStatusCard';
import { useEdu, type DiagramNoteItem, type GamificationConfigState } from '../../context/EduContext';
import { useUploads } from '../../context/UploadContext';
import {
  adminDeleteCuratedDoc,
  adminSavePlatformSettings,
  adminUpdateDocFields,
  adminUpsertCuratedDoc,
  fetchAdminOverviewFirestore,
} from '../../lib/firestoreStore';
import type {
  AdminStructuredNote,
  BoardName,
  ChapterInfo,
  ChapterResourceItem,
  ClassLevel,
  ContentStatus,
  MCQQuestion,
  MediumLanguage,
  PaperExamType,
  PaperVerificationStatus,
  PastPaper,
  ScienceDiagram,
  SolvedQuestion,
  SubjectId,
  SubjectMetaItem,
  SystemErrorLog,
  TextbookRecord,
} from '../../types/edu';
import { formatFileSizeMb, isValidPdfSelection } from '../../utils/uploadTextbookPdf';
import { isYouTubeUrl } from '../../utils/youtube';

interface AdminOverview {
  totalUsers: number;
  customPaperCount: number;
  contactMessageCount: number;
  users: Array<{ id: string; email: string; name: string; classLevel: string; board: string; createdAt: string }>;
  customPapers: PastPaper[];
  contactMessages: Array<{ id: string; name: string; email: string; message: string; createdAt: string }>;
  adminMcqs?: MCQQuestion[];
  customSubjects?: SubjectMetaItem[];
  customChapters?: ChapterInfo[];
  textbooks?: TextbookRecord[];
  adminNotes?: AdminStructuredNote[];
  shortLongQuestions?: SolvedQuestion[];
  adminDiagrams?: ScienceDiagram[];
  dailyChallengeOverrides?: Record<string, { date: string; title?: string; questionIds: string[] }>;
  gamificationConfig?: GamificationConfigState;
  chapterResources?: ChapterResourceItem[];
  diagramNotes?: DiagramNoteItem[];
  aiUsage?: { totalRequests: number; lastRequestAt: string | null; bySubject: Record<string, number> };
  systemErrors?: SystemErrorLog[];
  studentActivity?: {
    totalQuizResults: number;
    totalSavedNotes: number;
    activeLearners: number;
    totalStudyMinutes: number;
    totalConversations: number;
  };
  adminSettings?: {
    platformAnnouncement: string;
    allowStudentUploads: boolean;
    maxAiRequestsPerMinute?: number;
    maintenanceNotice: string;
  };
}

type AdminTab =
  | 'overview'
  | 'pdf-uploads'
  | 'storage-health'
  | 'bulk-import'
  | 'syllabus'
  | 'curriculum'
  | 'notes-qa'
  | 'quizzes'
  | 'exams'
  | 'resources'
  | 'gamification'
  | 'settings';

const WORKFLOW_STATUSES: ContentStatus[] = ['draft', 'under-review', 'verified', 'published'];

export const AdminConsolePage: React.FC = () => {
  const {
    authLoading,
    authSession,
    signInWithGoogleAccount,
    unlockAdminWithPasscode,
    lockAdminSession,
    syncFromCloud,
    allSubjects,
    allChapters,
    allTextbooks,
    allMcqs,
    adminNotes,
    allSolvedQa,
    allPapers,
    allDiagrams,
    gamificationConfig,
    refreshDynamicContent,
  } = useEdu();
  const { uploads, jobStats, lastCompletedUpload, startAdminTextbookUpload, startPaperUpload, cancelUpload } = useUploads();
  const [searchParams, setSearchParams] = useSearchParams();
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [adminStatusInfo, setAdminStatusInfo] = useState<{
    configured: boolean;
    usesEnvPasscode: boolean;
    requiresSetupTokenInProd?: boolean;
    bootstrapAllowed?: boolean;
  } | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [setupTokenInput, setSetupTokenInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [passcodeBusy, setPasscodeBusy] = useState(false);
  const [passcodeErr, setPasscodeErr] = useState('');
  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<AdminTab>(
    initialTabParam === 'pdf-uploads' ||
      initialTabParam === 'storage-health' ||
      initialTabParam === 'bulk-import' ||
      initialTabParam === 'syllabus' ||
      initialTabParam === 'curriculum' ||
      initialTabParam === 'notes-qa' ||
      initialTabParam === 'quizzes' ||
      initialTabParam === 'exams' ||
      initialTabParam === 'resources' ||
      initialTabParam === 'gamification' ||
      initialTabParam === 'settings'
      ? initialTabParam
      : 'overview'
  );

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (
      tabParam === 'overview' ||
      tabParam === 'pdf-uploads' ||
      tabParam === 'storage-health' ||
      tabParam === 'bulk-import' ||
      tabParam === 'syllabus' ||
      tabParam === 'curriculum' ||
      tabParam === 'notes-qa' ||
      tabParam === 'quizzes' ||
      tabParam === 'exams' ||
      tabParam === 'resources' ||
      tabParam === 'gamification' ||
      tabParam === 'settings'
    ) {
      setActiveTab(tabParam);
    } else if (!tabParam) {
      setActiveTab('overview');
    }
  }, [searchParams]);

  const isAdminUser = authSession?.role === 'admin';
  const hasFirestoreAdmin = Boolean(authSession?.isFirebaseAdmin);

  useEffect(() => {
    if (isAdminUser) return;
    let active = true;
    fetch('/api/auth/admin-status')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            configured?: boolean;
            usesEnvPasscode?: boolean;
            requiresSetupTokenInProd?: boolean;
            bootstrapAllowed?: boolean;
          } | null
        ) => {
          if (!active || !data) return;
          setAdminStatusInfo({
            configured: Boolean(data.configured),
            usesEnvPasscode: Boolean(data.usesEnvPasscode),
            requiresSetupTokenInProd: Boolean(data.requiresSetupTokenInProd),
            bootstrapAllowed: data.bootstrapAllowed,
          });
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAdminUser]);

  // Curriculum: Subject, Chapter, Textbook
  const [subjName, setSubjName] = useState('');
  const [subjNameUr, setSubjNameUr] = useState('');
  const [subjCode, setSubjCode] = useState('');
  const [subjCat, setSubjCat] = useState<'science' | 'math-lang' | 'compulsory'>('science');
  const [subjClasses, setSubjClasses] = useState<'both' | '9' | '10'>('both');

  const [chapClass, setChapClass] = useState<ClassLevel>('9');
  const [chapSubj, setChapSubj] = useState<SubjectId>('biology');
  const [chapNum, setChapNum] = useState(1);
  const [chapTitle, setChapTitle] = useState('');
  const [chapTitleUr, setChapTitleUr] = useState('');
  const [chapSummary, setChapSummary] = useState('');
  const [chapStatus, setChapStatus] = useState<ContentStatus>('published');

  const [tbTitle, setTbTitle] = useState('');
  const [tbClass, setTbClass] = useState<ClassLevel>('9');
  const [tbSubj, setTbSubj] = useState<SubjectId>('biology');
  const [tbLang, setTbLang] = useState<MediumLanguage>('English');
  const [tbEdition, setTbEdition] = useState('Practice Syllabus Edition');
  const [tbDesc, setTbDesc] = useState('');
  const [tbOfficialUrl, setTbOfficialUrl] = useState('');
  const [tbChaptersRaw, setTbChaptersRaw] = useState('');
  const [tbPdfFile, setTbPdfFile] = useState<File | null>(null);
  const [tbJobId, setTbJobId] = useState<string | null>(null);
  const [tbStatus, setTbStatus] = useState<ContentStatus>('published');

  // Admin Past Paper PDF upload state
  const [apTitle, setApTitle] = useState('');
  const [apClass, setApClass] = useState<ClassLevel>('10');
  const [apSubj, setApSubj] = useState<SubjectId>('biology');
  const [apBoard, setApBoard] = useState<BoardName>('BISE Hyderabad');
  const [apYear, setApYear] = useState(2024);
  const [apType, setApType] = useState<PaperExamType>('Official Model Paper');
  const [apVerif, setApVerif] = useState<PaperVerificationStatus>('model-paper');
  const [apLang, setApLang] = useState<MediumLanguage>('English');
  const [apFile, setApFile] = useState<File | null>(null);
  const [apUrl, setApUrl] = useState('');
  const [apDesc, setApDesc] = useState('');
  const [apJobId, setApJobId] = useState<string | null>(null);
  const [paperModFilter, setPaperModFilter] = useState<'all' | ContentStatus>('all');
  const [batchModerating, setBatchModerating] = useState(false);

  // Bulk Past Paper Multi-PDF queue state
  const [bulkFiles, setBulkFiles] = useState<Array<{ file: File; title: string; year: number }>>([]);
  const [bulkClass, setBulkClass] = useState<ClassLevel>('10');
  const [bulkSubj, setBulkSubj] = useState<SubjectId>('biology');
  const [bulkBoard, setBulkBoard] = useState<BoardName>('BISE Hyderabad');
  const [bulkType, setBulkType] = useState<PaperExamType>('Annual Past Paper');
  const [bulkVerif, setBulkVerif] = useState<PaperVerificationStatus>('verified-official');
  const [bulkLang, setBulkLang] = useState<MediumLanguage>('English');

  // 12-Part Structured Note & Short/Long Q&A
  const [noteTitle, setNoteTitle] = useState('');
  const [noteClass, setNoteClass] = useState<ClassLevel>('9');
  const [noteSubj, setNoteSubj] = useState<SubjectId>('biology');
  const [noteChapter, setNoteChapter] = useState('Chapter 1');
  const [noteLang, setNoteLang] = useState<MediumLanguage>('English');
  const [noteOverview, setNoteOverview] = useState('');
  const [noteKeyConcepts, setNoteKeyConcepts] = useState('');
  const [noteDefinitions, setNoteDefinitions] = useState('');
  const [noteExplanations, setNoteExplanations] = useState('');
  const [noteFormulas, setNoteFormulas] = useState('');
  const [noteSolvedEx, setNoteSolvedEx] = useState('');
  const [noteShortQa, setNoteShortQa] = useState('');
  const [noteLongQa, setNoteLongQa] = useState('');
  const [noteMcqs, setNoteMcqs] = useState('');
  const [noteDiagrams, setNoteDiagrams] = useState('');
  const [noteMistakes, setNoteMistakes] = useState('');
  const [noteRevision, setNoteRevision] = useState('');
  const [noteStatus, setNoteStatus] = useState<ContentStatus>('published');

  const [qaClass, setQaClass] = useState<ClassLevel>('9');
  const [qaSubj, setQaSubj] = useState<SubjectId>('biology');
  const [qaType, setQaType] = useState<'short' | 'long'>('short');
  const [qaMarks, setQaMarks] = useState(4);
  const [qaChapterTitle, setQaChapterTitle] = useState('Core Sindh Board Syllabus');
  const [qaQuestion, setQaQuestion] = useState('');
  const [qaAnswer, setQaAnswer] = useState('');
  const [qaTip, setQaTip] = useState('');
  const [qaStatus, setQaStatus] = useState<ContentStatus>('published');

  // Daily Challenge override state
  const today = new Date().toISOString().slice(0, 10);
  const [dcTitle, setDcTitle] = useState('');
  const [dcSelectedIds, setDcSelectedIds] = useState<string[]>([]);

  // Gamification form state
  const [gamConfig, setGamConfig] = useState<GamificationConfigState | null>(null);

  // Chapter resource & Diagram note forms
  const [resChapterId, setResChapterId] = useState(allChapters[0]?.id || 'bio-9-ch1');
  const [resTitle, setResTitle] = useState('');
  const [resDesc, setResDesc] = useState('');
  const [resUrl, setResUrl] = useState('');

  const [dNoteDiagramId, setDNoteDiagramId] = useState(allDiagrams[0]?.id || 'respiratory-system');
  const [dNoteTitle, setDNoteTitle] = useState('');
  const [dNoteContent, setDNoteContent] = useState('');

  // Platform Settings state
  const [announcement, setAnnouncement] = useState('');
  const [maintenanceNotice, setMaintenanceNotice] = useState('');
  const [allowUploads, setAllowUploads] = useState(true);
  const [maxAiPerMin, setMaxAiPerMin] = useState(25);

  const tbJob = tbJobId ? uploads.find((u) => u.id === tbJobId) || null : null;
  const tbUploading = tbJob?.phase === 'uploading' || tbJob?.phase === 'finalizing';
  const apJob = apJobId ? uploads.find((u) => u.id === apJobId) || null : null;
  const apUploading = apJob?.phase === 'uploading' || apJob?.phase === 'finalizing';

  async function adminApiRequest(url: string, method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', body?: unknown) {
    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || `Admin request failed (${res.status}).`);
    }
    return data;
  }

  async function fetchOverview() {
    if (!isAdminUser) return;
    setLoadingOverview(true);
    try {
      if (hasFirestoreAdmin) {
        const [{ users, contactMessages, dyn, studentActivity }, metricsRes] = await Promise.all([
          fetchAdminOverviewFirestore(),
          authSession?.token
            ? fetch('/api/admin/metrics', {
                credentials: 'include',
                headers: { Authorization: `Bearer ${authSession.token}` },
              })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null)
            : Promise.resolve(null),
        ]);
        const mergedGam: GamificationConfigState = {
          ...gamificationConfig,
          ...(typeof dyn.platformSettings?.xpPerChapter === 'number'
            ? { xpPerChapter: dyn.platformSettings.xpPerChapter }
            : {}),
          ...(typeof dyn.platformSettings?.xpPerQuizCorrect === 'number'
            ? { xpPerQuizCorrect: dyn.platformSettings.xpPerQuizCorrect }
            : {}),
          ...(typeof dyn.platformSettings?.xpPerDailyCorrect === 'number'
            ? { xpPerDailyCorrect: dyn.platformSettings.xpPerDailyCorrect }
            : {}),
          ...(Array.isArray(dyn.platformSettings?.achievementRules)
            ? { achievementRules: dyn.platformSettings.achievementRules as GamificationConfigState['achievementRules'] }
            : {}),
        };
        const built: AdminOverview = {
          totalUsers: users.length,
          customPaperCount: dyn.papers.length,
          contactMessageCount: contactMessages.length,
          users,
          customPapers: dyn.papers,
          contactMessages,
          adminMcqs: dyn.adminMcqs,
          customSubjects: dyn.customSubjects,
          customChapters: dyn.customChapters,
          textbooks: dyn.textbooks,
          adminNotes: dyn.adminNotes,
          shortLongQuestions: dyn.shortLongQuestions,
          adminDiagrams: dyn.adminDiagrams,
          dailyChallengeOverrides: dyn.dailyChallengeOverrides,
          gamificationConfig: mergedGam,
          chapterResources: dyn.chapterResources,
          diagramNotes: dyn.diagramNotes,
          aiUsage: metricsRes?.aiUsage,
          systemErrors: Array.isArray(metricsRes?.systemErrors) ? metricsRes.systemErrors : [],
          studentActivity: studentActivity || {
            totalQuizResults: 0,
            totalSavedNotes: 0,
            activeLearners: users.length,
            totalStudyMinutes: 0,
            totalConversations: 0,
          },
          adminSettings: dyn.platformSettings
            ? {
                platformAnnouncement: dyn.platformSettings.platformAnnouncement,
                allowStudentUploads: dyn.platformSettings.allowStudentUploads,
                maintenanceNotice: dyn.platformSettings.maintenanceNotice,
              }
            : { platformAnnouncement: '', allowStudentUploads: true, maintenanceNotice: '' },
        };
        setOverview(built);
        setGamConfig(mergedGam);
        if (built.adminSettings) {
          setAnnouncement(built.adminSettings.platformAnnouncement || '');
          setMaintenanceNotice(built.adminSettings.maintenanceNotice || '');
          setAllowUploads(Boolean(built.adminSettings.allowStudentUploads));
        }
        const todayOv = dyn.dailyChallengeOverrides?.[today];
        if (todayOv) {
          setDcTitle(todayOv.title || '');
          setDcSelectedIds(todayOv.questionIds || []);
        }
      } else {
        const serverOverview = (await adminApiRequest('/api/admin/overview', 'GET')) as AdminOverview;
        const mergedGam: GamificationConfigState = {
          ...gamificationConfig,
          ...(serverOverview.gamificationConfig || {}),
        };
        setOverview({ ...serverOverview, gamificationConfig: mergedGam });
        setGamConfig(mergedGam);
        if (serverOverview.adminSettings) {
          setAnnouncement(serverOverview.adminSettings.platformAnnouncement || '');
          setMaintenanceNotice(serverOverview.adminSettings.maintenanceNotice || '');
          setAllowUploads(Boolean(serverOverview.adminSettings.allowStudentUploads));
          if (typeof serverOverview.adminSettings.maxAiRequestsPerMinute === 'number') {
            setMaxAiPerMin(serverOverview.adminSettings.maxAiRequestsPerMinute);
          }
        }
        const todayOv = serverOverview.dailyChallengeOverrides?.[today];
        if (todayOv) {
          setDcTitle(todayOv.title || '');
          setDcSelectedIds(todayOv.questionIds || []);
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load admin overview.');
    } finally {
      setLoadingOverview(false);
    }
  }

  useEffect(() => {
    if (isAdminUser) {
      void fetchOverview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminUser]);

  useEffect(() => {
    if (!lastCompletedUpload || !isAdminUser) return;
    if (
      lastCompletedUpload.kind === 'admin-textbook' ||
      lastCompletedUpload.kind === 'textbook' ||
      lastCompletedUpload.kind === 'paper'
    ) {
      void fetchOverview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastCompletedUpload?.completedAt, isAdminUser]);

  useEffect(() => {
    if (!tbJob) return;
    if (tbJob.phase === 'completed') {
      setTbTitle('');
      setTbDesc('');
      setTbOfficialUrl('');
      setTbChaptersRaw('');
      setTbPdfFile(null);
      setTbJobId(null);
      flash('Textbook published to Library.');
    } else if (tbJob.phase === 'error' || tbJob.phase === 'cancelled') {
      setError(tbJob.error || 'Unable to upload textbook.');
      setTbJobId(null);
    }
  }, [tbJob]);

  useEffect(() => {
    if (!apJob) return;
    if (apJob.phase === 'completed') {
      setApTitle('');
      setApDesc('');
      setApUrl('');
      setApFile(null);
      setApJobId(null);
      flash('Past paper uploaded and published.');
    } else if (apJob.phase === 'error' || apJob.phase === 'cancelled') {
      setError(apJob.error || 'Unable to upload past paper.');
      setApJobId(null);
    }
  }, [apJob]);

  async function handlePasscodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (passcodeBusy) return;
    setPasscodeErr('');
    const isSetupMode = adminStatusInfo ? !adminStatusInfo.configured : false;
    const minLen = isSetupMode ? 8 : 1;
    if (passcodeInput.trim().length < minLen) {
      setPasscodeErr(
        isSetupMode
          ? 'Administrator passcode must be at least 8 characters.'
          : 'Administrator passcode is required.'
      );
      return;
    }
    if (isSetupMode && passcodeInput.trim() !== confirmPasscodeInput.trim()) {
      setPasscodeErr('Passcodes do not match. Please enter the same passcode twice.');
      return;
    }
    if (isSetupMode && adminStatusInfo?.requiresSetupTokenInProd && !setupTokenInput.trim()) {
      setPasscodeErr('One-time ADMIN_SETUP_TOKEN is required to bootstrap admin access in production.');
      return;
    }
    setPasscodeBusy(true);
    try {
      await unlockAdminWithPasscode(
        passcodeInput.trim(),
        isSetupMode ? 'bootstrap' : 'login',
        setupTokenInput.trim() || undefined
      );
      setPasscodeInput('');
      setConfirmPasscodeInput('');
      setSetupTokenInput('');
      flash(isSetupMode ? 'Administrator passcode configured and unlocked.' : 'Admin Console unlocked.');
    } catch (err: unknown) {
      setPasscodeErr(err instanceof Error ? err.message : 'Unable to unlock Admin Console.');
    } finally {
      setPasscodeBusy(false);
    }
  }

  async function handleGoogleAdminSignIn() {
    setError('');
    try {
      await signInWithGoogleAccount();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  }

  function flash(msg: string) {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(''), 3500);
  }

  async function verifyPaper(id: string, verificationStatus: string, contentStatus?: ContentStatus) {
    if (!isAdminUser) return;
    try {
      await Promise.all([
        adminApiRequest(`/api/admin/papers/${encodeURIComponent(id)}/verify`, 'PATCH', {
          verificationStatus,
          ...(contentStatus ? { contentStatus } : {}),
        }).catch(() => null),
        hasFirestoreAdmin
          ? adminUpdateDocFields('papers', id, {
              verificationStatus,
              ...(contentStatus ? { contentStatus } : {}),
            })
          : Promise.resolve(),
      ]);
      await Promise.all([fetchOverview(), refreshDynamicContent()]);
      flash('Paper status updated.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to update paper.');
    }
  }

  async function deletePaper(id: string) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/papers/${encodeURIComponent(id)}`, 'DELETE').catch(() => null),
      hasFirestoreAdmin ? adminDeleteCuratedDoc('papers', id) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Paper deleted.');
  }

  async function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser) return;
    const classLevels: ClassLevel[] = subjClasses === 'both' ? ['9', '10'] : [subjClasses];
    const id = `subj-${subjName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}-${Date.now().toString(36)}`;
    const payload = {
      name: subjName.trim(),
      nameUr: (subjNameUr || subjName).trim(),
      code: (subjCode || subjName.slice(0, 4)).toUpperCase(),
      category: subjCat,
      classLevels,
      contentStatus: 'published' as ContentStatus,
    };
    await Promise.all([
      adminApiRequest('/api/admin/subjects', 'POST', payload).catch(() => null),
      hasFirestoreAdmin ? adminUpsertCuratedDoc('customSubjects', id, payload) : Promise.resolve(),
    ]);
    setSubjName('');
    setSubjNameUr('');
    setSubjCode('');
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Subject added to library.');
  }

  async function handleDeleteSubject(id: string) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/subjects/${encodeURIComponent(id)}`, 'DELETE').catch(() => null),
      hasFirestoreAdmin ? adminDeleteCuratedDoc('customSubjects', id) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Subject removed.');
  }

  async function handleAddChapter(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser) return;
    const id = `${chapSubj}-${chapClass}-ch${chapNum}-${Date.now().toString(36)}`;
    const payload = {
      number: chapNum,
      classLevel: chapClass,
      subject: chapSubj,
      title: chapTitle.trim(),
      titleUr: (chapTitleUr || chapTitle).trim(),
      summary: chapSummary.trim() || `${chapTitle.trim()} — Sindh Board Class ${chapClass}`,
      keyTerms: [],
      learningObjectives: [],
      contentStatus: chapStatus,
    };
    await Promise.all([
      adminApiRequest('/api/admin/chapters', 'POST', payload).catch(() => null),
      hasFirestoreAdmin ? adminUpsertCuratedDoc('customChapters', id, payload) : Promise.resolve(),
    ]);
    setChapTitle('');
    setChapTitleUr('');
    setChapSummary('');
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Chapter published.');
  }

  async function handleChapterStatus(id: string, contentStatus: ContentStatus) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/chapters/${encodeURIComponent(id)}/status`, 'PATCH', { contentStatus }).catch(() => null),
      hasFirestoreAdmin ? adminUpdateDocFields('customChapters', id, { contentStatus }) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Chapter workflow status updated.');
  }

  async function handleDeleteChapter(id: string) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/chapters/${encodeURIComponent(id)}`, 'DELETE').catch(() => null),
      hasFirestoreAdmin ? adminDeleteCuratedDoc('customChapters', id) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Chapter deleted.');
  }

  function handleTbFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const validationErr = isValidPdfSelection(file);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError('');
    setTbPdfFile(file);
  }

  function handleAddTextbook(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser || !authSession || tbUploading) return;
    setError('');
    const jobId = startAdminTextbookUpload({
      file: tbPdfFile,
      adminToken: authSession.token,
      title: tbTitle,
      classLevel: tbClass,
      subject: tbSubj,
      language: tbLang,
      edition: tbEdition,
      description: tbDesc,
      officialPortalUrl: tbOfficialUrl.trim() || undefined,
      chaptersList: tbChaptersRaw
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean),
      contentStatus: tbStatus,
    });
    setTbJobId(jobId);
  }

  function handleApFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const validationErr = isValidPdfSelection(file);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError('');
    setApFile(file);
    if (!apTitle.trim()) {
      setApTitle(file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim());
    }
  }

  function handleAdminAddPaper(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser || !authSession || apUploading) return;
    if (!apTitle.trim()) {
      setError('Past paper title is required.');
      return;
    }
    if (!apFile && !apUrl.trim()) {
      setError('Please select a PDF file or enter an external PDF URL.');
      return;
    }
    setError('');
    const jobId = startPaperUpload({
      file: apFile,
      token: authSession.token,
      title: apTitle.trim(),
      subject: apSubj,
      classLevel: apClass,
      board: apBoard,
      year: apYear,
      examType: apType,
      verificationStatus: apVerif,
      language: apLang,
      solutionStatus: 'Unsolved',
      isRepeated: false,
      description: apDesc.trim() || `${apBoard} Class ${apClass} ${apSubj} resource.`,
      url: apUrl.trim() || undefined,
    });
    setApJobId(jobId);
  }

  function handleSelectBulkPapers(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = Array.from(e.target.files || []);
    if (fileList.length === 0) return;
    const valid: Array<{ file: File; title: string; year: number }> = [];
    for (const file of fileList) {
      const err = isValidPdfSelection(file);
      if (err) {
        setError(`${file.name}: ${err}`);
        continue;
      }
      const yearMatch = file.name.match(/(20[12]\d)/);
      const parsedYear = yearMatch ? Number(yearMatch[1]) : 2024;
      const cleanedTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      valid.push({ file, title: cleanedTitle || file.name, year: parsedYear });
    }
    if (valid.length > 0) {
      setError('');
      setBulkFiles((prev) => [...prev, ...valid].slice(0, 20));
    }
    e.target.value = '';
  }

  function handleStartBulkPaperUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser || !authSession || bulkFiles.length === 0) return;
    bulkFiles.forEach((item) => {
      startPaperUpload({
        file: item.file,
        token: authSession.token,
        title: item.title.trim() || item.file.name,
        subject: bulkSubj,
        classLevel: bulkClass,
        board: bulkBoard,
        year: item.year,
        examType: bulkType,
        verificationStatus: bulkVerif,
        language: bulkLang,
        solutionStatus: 'Unsolved',
        isRepeated: false,
        description: `${bulkBoard} Class ${bulkClass} ${bulkSubj} (${item.year}) past paper resource.`,
      });
    });
    const count = bulkFiles.length;
    setBulkFiles([]);
    flash(`Queued ${count} PDF upload(s) in background tray.`);
  }

  async function handleBatchPublishPapers() {
    if (!isAdminUser || !overview?.customPapers.length) return;
    const targets = overview.customPapers.filter(
      (p) => (p.contentStatus || 'published') !== 'published'
    );
    if (targets.length === 0) {
      flash('All uploaded papers are already published.');
      return;
    }
    setBatchModerating(true);
    try {
      await Promise.all(
        targets.map((p) =>
          Promise.all([
            adminApiRequest(`/api/admin/papers/${encodeURIComponent(p.id)}/verify`, 'PATCH', {
              contentStatus: 'published',
            }).catch(() => null),
            hasFirestoreAdmin
              ? adminUpdateDocFields('papers', p.id, { contentStatus: 'published' })
              : Promise.resolve(),
          ])
        )
      );
      await Promise.all([fetchOverview(), refreshDynamicContent()]);
      flash(`Published ${targets.length} pending past paper(s).`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Batch publish failed.');
    } finally {
      setBatchModerating(false);
    }
  }

  async function handleTextbookStatus(id: string, contentStatus: ContentStatus) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/textbooks/${encodeURIComponent(id)}/status`, 'PATCH', { contentStatus }).catch(() => null),
      hasFirestoreAdmin ? adminUpdateDocFields('textbooks', id, { contentStatus }) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Textbook workflow status updated.');
  }

  async function handleDeleteTextbook(id: string) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/textbooks/${encodeURIComponent(id)}`, 'DELETE').catch(() => null),
      hasFirestoreAdmin ? adminDeleteCuratedDoc('textbooks', id) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Textbook deleted.');
  }

  async function handleAddStructuredNote(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser) return;
    const splitLines = (raw: string) => raw.split('\n').map((l) => l.trim()).filter(Boolean);
    const parseDefs = (raw: string) =>
      splitLines(raw).map((l) => {
        const [term, ...rest] = l.split(':');
        return { term: term.trim(), meaning: rest.join(':').trim() || term.trim() };
      });
    const parseQa = (raw: string) =>
      splitLines(raw).map((l) => {
        const [q, ...rest] = l.split('|');
        return { q: q.trim(), a: rest.join('|').trim() || q.trim() };
      });

    const id = `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const payload = {
      title: noteTitle.trim(),
      classLevel: noteClass,
      subject: noteSubj,
      chapter: noteChapter.trim(),
      language: noteLang,
      overview: noteOverview,
      keyConcepts: splitLines(noteKeyConcepts),
      definitions: parseDefs(noteDefinitions),
      explanations: noteExplanations,
      formulas: splitLines(noteFormulas),
      solvedExamples: noteSolvedEx,
      shortQuestions: parseQa(noteShortQa),
      longQuestions: parseQa(noteLongQa),
      mcqsSummary: splitLines(noteMcqs),
      diagramsToPractice: splitLines(noteDiagrams),
      commonMistakes: splitLines(noteMistakes),
      quickRevisionSheet: noteRevision,
      contentStatus: noteStatus,
    };
    await Promise.all([
      adminApiRequest('/api/admin/notes', 'POST', payload).catch(() => null),
      hasFirestoreAdmin ? adminUpsertCuratedDoc('adminNotes', id, payload) : Promise.resolve(),
    ]);
    setNoteTitle('');
    setNoteOverview('');
    setNoteKeyConcepts('');
    setNoteDefinitions('');
    setNoteExplanations('');
    setNoteFormulas('');
    setNoteSolvedEx('');
    setNoteShortQa('');
    setNoteLongQa('');
    setNoteMcqs('');
    setNoteDiagrams('');
    setNoteMistakes('');
    setNoteRevision('');
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('12-part structured note saved.');
  }

  async function handleNoteStatus(id: string, contentStatus: ContentStatus) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/notes/${encodeURIComponent(id)}/status`, 'PATCH', { contentStatus }).catch(() => null),
      hasFirestoreAdmin ? adminUpdateDocFields('adminNotes', id, { contentStatus }) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Note status updated.');
  }

  async function handleDeleteStructuredNote(id: string) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/notes/${encodeURIComponent(id)}`, 'DELETE').catch(() => null),
      hasFirestoreAdmin ? adminDeleteCuratedDoc('adminNotes', id) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Structured note deleted.');
  }

  async function handleAddShortLong(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser) return;
    const id = `qa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const payload = {
      classLevel: qaClass,
      subject: qaSubj,
      type: qaType,
      marks: qaMarks,
      chapterId: `${qaSubj}-${qaClass}`,
      chapterTitle: qaChapterTitle.trim(),
      question: qaQuestion.trim(),
      answer: qaAnswer.trim(),
      boardStyleTip: qaTip.trim(),
      contentStatus: qaStatus,
    };
    await Promise.all([
      adminApiRequest('/api/admin/short-long', 'POST', payload).catch(() => null),
      hasFirestoreAdmin ? adminUpsertCuratedDoc('shortLongQuestions', id, payload) : Promise.resolve(),
    ]);
    setQaQuestion('');
    setQaAnswer('');
    setQaTip('');
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Short/Long board Q&A published.');
  }

  async function handleShortLongStatus(id: string, contentStatus: ContentStatus) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/short-long/${encodeURIComponent(id)}/status`, 'PATCH', { contentStatus }).catch(() => null),
      hasFirestoreAdmin ? adminUpdateDocFields('shortLongQuestions', id, { contentStatus }) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Q&A workflow status updated.');
  }

  async function handleDeleteShortLong(id: string) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/short-long/${encodeURIComponent(id)}`, 'DELETE').catch(() => null),
      hasFirestoreAdmin ? adminDeleteCuratedDoc('shortLongQuestions', id) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Q&A deleted.');
  }

  async function handleSaveDailyChallenge(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser) return;
    const payload = {
      date: today,
      title: dcTitle || `Featured Daily Challenge (${today})`,
      questionIds: dcSelectedIds,
      contentStatus: 'published' as ContentStatus,
    };
    await Promise.all([
      adminApiRequest('/api/admin/daily-challenge', 'PUT', payload).catch(() => null),
      hasFirestoreAdmin
        ? dcSelectedIds.length === 0
          ? adminDeleteCuratedDoc('dailyChallengeOverrides', today)
          : adminUpsertCuratedDoc('dailyChallengeOverrides', today, payload)
        : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash(dcSelectedIds.length > 0 ? 'Today’s Daily Challenge override saved.' : 'Cleared Daily Challenge override.');
  }

  async function handleSaveGamification(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser || !gamConfig) return;
    await Promise.all([
      adminApiRequest('/api/admin/gamification', 'PUT', gamConfig).catch(() => null),
      hasFirestoreAdmin
        ? adminSavePlatformSettings({
            platformAnnouncement: announcement,
            maintenanceNotice,
            allowStudentUploads: allowUploads,
            xpPerChapter: gamConfig.xpPerChapter,
            xpPerQuizCorrect: gamConfig.xpPerQuizCorrect,
            xpPerDailyCorrect: gamConfig.xpPerDailyCorrect,
            achievementRules: gamConfig.achievementRules,
          })
        : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Gamification & Achievement XP rules updated.');
  }

  async function handleAddChapterResource(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser) return;
    const id = `res-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const payload = {
      chapterId: resChapterId,
      title: resTitle.trim(),
      description: resDesc.trim(),
      ...(resUrl.trim() ? { url: resUrl.trim() } : {}),
      contentStatus: 'published' as ContentStatus,
    };
    await Promise.all([
      adminApiRequest('/api/admin/chapter-resources', 'POST', payload).catch(() => null),
      hasFirestoreAdmin ? adminUpsertCuratedDoc('chapterResources', id, payload) : Promise.resolve(),
    ]);
    setResTitle('');
    setResDesc('');
    setResUrl('');
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Chapter resource published.');
  }

  async function handleDeleteChapterResource(id: string) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/chapter-resources/${encodeURIComponent(id)}`, 'DELETE').catch(() => null),
      hasFirestoreAdmin ? adminDeleteCuratedDoc('chapterResources', id) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
  }

  async function handleAddDiagramNote(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser) return;
    const id = `dnote-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const payload = {
      diagramId: dNoteDiagramId,
      title: dNoteTitle.trim(),
      content: dNoteContent.trim(),
      contentStatus: 'published' as ContentStatus,
    };
    await Promise.all([
      adminApiRequest('/api/admin/diagram-notes', 'POST', payload).catch(() => null),
      hasFirestoreAdmin ? adminUpsertCuratedDoc('diagramNotes', id, payload) : Promise.resolve(),
    ]);
    setDNoteTitle('');
    setDNoteContent('');
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Diagram study note published.');
  }

  async function handleDeleteDiagramNote(id: string) {
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest(`/api/admin/diagram-notes/${encodeURIComponent(id)}`, 'DELETE').catch(() => null),
      hasFirestoreAdmin ? adminDeleteCuratedDoc('diagramNotes', id) : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
  }

  async function handleClearSystemErrors() {
    if (!isAdminUser || !authSession?.token) return;
    try {
      const res = await fetch('/api/admin/system-errors', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authSession.token}` },
      });
      if (!res.ok) throw new Error('Failed to clear server system logs.');
      setOverview((prev) => (prev ? { ...prev, systemErrors: [] } : prev));
      flash('Backend error logs cleared.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not clear backend logs.');
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdminUser) return;
    await Promise.all([
      adminApiRequest('/api/admin/settings', 'PUT', {
        platformAnnouncement: announcement,
        maintenanceNotice,
        allowStudentUploads: allowUploads,
        maxAiRequestsPerMinute: maxAiPerMin,
      }).catch(() => null),
      hasFirestoreAdmin
        ? adminSavePlatformSettings({
            platformAnnouncement: announcement,
            maintenanceNotice,
            allowStudentUploads: allowUploads,
            ...(gamConfig
              ? {
                  xpPerChapter: gamConfig.xpPerChapter,
                  xpPerQuizCorrect: gamConfig.xpPerQuizCorrect,
                  xpPerDailyCorrect: gamConfig.xpPerDailyCorrect,
                  achievementRules: gamConfig.achievementRules,
                }
              : {}),
          })
        : Promise.resolve(),
    ]);
    await Promise.all([fetchOverview(), refreshDynamicContent()]);
    flash('Platform settings saved.');
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] text-xs text-slate-500 dark:text-[#A8B7CA]">
        Verifying administrator access...
      </div>
    );
  }

  if (!isAdminUser) {
    const isFirstTimeSetup = adminStatusInfo ? !adminStatusInfo.configured : false;
    const bootstrapBlocked = Boolean(
      isFirstTimeSetup && adminStatusInfo && adminStatusInfo.bootstrapAllowed === false
    );
    return (
      <div className="mx-auto max-w-xl space-y-5">
        {/* Google Admin Sign-In (Primary for Starter-tier / ADMIN_EMAILS setup) */}
        <div className="rounded-2xl border border-slate-200 bg-surface p-6 dark:border-navy-soft dark:bg-navy space-y-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal/15 text-teal dark:text-saffron">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-navy dark:text-white">
                {authSession ? 'Signed In with Google Account' : 'Sign In as Admin with Google'}
              </h2>
              <p className="text-xs text-muted dark:text-[#9FB2C2]">
                {authSession
                  ? 'Your account does not currently have admin access.'
                  : 'Recommended for Starter-tier Firebase projects using ADMIN_EMAILS.'}
              </p>
            </div>
          </div>

          {!authSession ? (
            <>
              <p className="text-xs text-muted dark:text-[#9FB2C2] leading-relaxed">
                Sign in with a <strong>verified Google email</strong> that is added to your server&apos;s{' '}
                <code className="font-mono">ADMIN_EMAILS</code> environment variable and the{' '}
                <code className="font-mono">adminEmails()</code> list in <code className="font-mono">firestore.rules</code>.
              </p>
              {error && (
                <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {error}
                </div>
              )}
              <button
                type="button"
                onClick={handleGoogleAdminSignIn}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-saffron px-4 py-2.5 text-xs font-bold text-navy hover:bg-saffron-hover transition-colors"
              >
                <LogIn className="h-4 w-4" />
                <span>Sign in with Google</span>
              </button>
            </>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-muted dark:text-[#9FB2C2] leading-relaxed">
                Signed in as <strong className="text-navy dark:text-white">{authSession.email}</strong> (Student account). Add this email to{' '}
                <code className="font-mono">ADMIN_EMAILS</code> in your hosting environment variables and to{' '}
                <code className="font-mono">adminEmails()</code> in Firebase Console → Firestore Rules, then click recheck below.
              </p>
              <div className="rounded-xl border border-slate-200 bg-canvas px-3 py-2 font-mono text-[11px] text-navy dark:border-navy-soft dark:bg-navy-deep dark:text-saffron select-all break-all">
                {authSession.email}
              </div>
              <button
                type="button"
                onClick={() => syncFromCloud()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-navy hover:bg-canvas dark:border-navy-soft dark:text-white dark:hover:bg-navy-soft"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Recheck Admin Access</span>
              </button>
            </div>
          )}
        </div>

        {/* Administrator Passcode Unlock / Setup */}
        <form
          onSubmit={handlePasscodeSubmit}
          className="rounded-2xl border border-slate-200 bg-surface p-6 dark:border-navy-soft dark:bg-navy space-y-4 shadow-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy/10 text-teal dark:bg-navy-deep dark:text-saffron">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-navy dark:text-white">
                  {isFirstTimeSetup ? 'Alternative: Set Up Administrator Passcode' : 'Administrator Passcode'}
                </h3>
                <p className="text-xs text-muted dark:text-[#9FB2C2]">
                  {isFirstTimeSetup
                    ? 'Claim first-time local Admin passcode access if ADMIN_SETUP_TOKEN is configured on the server.'
                    : 'Enter your Administrator Passcode to unlock PDF Uploads, curriculum management, and moderation.'}
                </p>
              </div>
            </div>
          </div>

          {bootstrapBlocked && (
            <div
              role="status"
              className="rounded-xl border border-saffron/60 bg-saffron/15 px-3.5 py-3 text-xs text-navy dark:border-saffron/40 dark:bg-saffron/10 dark:text-[#F1F6F7] space-y-1"
            >
              <p className="font-bold">Passcode setup is disabled on this deployed server.</p>
              <p className="leading-relaxed">
                Neither <code className="font-mono">ADMIN_SETUP_TOKEN</code> nor <code className="font-mono">ADMIN_PASSCODE</code> is set in the server environment. Use <strong>Sign in with Google</strong> above with your <code className="font-mono">ADMIN_EMAILS</code> address, or add <code className="font-mono">ADMIN_PASSCODE</code> (or <code className="font-mono">ADMIN_SETUP_TOKEN</code>) in your hosting Environment Variables and redeploy.
              </p>
            </div>
          )}

          <div className="space-y-3">
            {isFirstTimeSetup && adminStatusInfo?.requiresSetupTokenInProd && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-navy dark:text-slate-200">
                  One-Time Setup Token (<code className="font-mono">ADMIN_SETUP_TOKEN</code>)
                </span>
                <input
                  type="password"
                  value={setupTokenInput}
                  onChange={(e) => setSetupTokenInput(e.target.value)}
                  placeholder="Enter one-time ADMIN_SETUP_TOKEN from server env"
                  required
                  disabled={bootstrapBlocked}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-canvas px-3.5 py-2.5 text-sm text-navy focus:border-teal focus:outline-none disabled:opacity-50 dark:border-navy-soft dark:bg-navy-deep dark:text-white"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-navy dark:text-slate-200">
                {isFirstTimeSetup ? 'New Administrator Passcode (min 8 characters)' : 'Administrator Passcode'}
              </span>
              <div className="relative">
                <input
                  type={showPasscode ? 'text' : 'password'}
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder={isFirstTimeSetup ? 'Create a strong admin passcode' : 'Enter admin passcode'}
                  required
                  minLength={isFirstTimeSetup ? 8 : 1}
                  disabled={bootstrapBlocked}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-canvas px-3.5 py-2.5 pe-11 text-sm text-navy focus:border-teal focus:outline-none disabled:opacity-50 dark:border-navy-soft dark:bg-navy-deep dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  className="absolute end-1.5 top-1/2 -translate-y-1/2 inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-muted hover:text-navy dark:text-[#9FB2C2] dark:hover:text-white"
                  aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                >
                  {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            {isFirstTimeSetup && (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-navy dark:text-slate-200">
                  Confirm Administrator Passcode
                </span>
                <input
                  type={showPasscode ? 'text' : 'password'}
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  placeholder="Re-enter administrator passcode"
                  required
                  minLength={8}
                  disabled={bootstrapBlocked}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-canvas px-3.5 py-2.5 text-sm text-navy focus:border-teal focus:outline-none disabled:opacity-50 dark:border-navy-soft dark:bg-navy-deep dark:text-white"
                />
              </label>
            )}
          </div>

          {passcodeErr && (
            <div role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
              {passcodeErr}
            </div>
          )}

          <button
            type="submit"
            disabled={passcodeBusy || bootstrapBlocked}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-teal py-2.5 text-xs font-bold text-white hover:bg-teal-hover disabled:opacity-50 transition-colors"
          >
            <Shield className="h-4 w-4" />
            <span>
              {passcodeBusy
                ? 'Verifying...'
                : isFirstTimeSetup
                ? 'Create Passcode & Open Admin Console'
                : 'Unlock Admin Console & PDF Uploads'}
            </span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Admin Mode & Quick Upload Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1E3554] bg-[#0D1B2D] px-4 py-3 text-xs text-[#F8FAFC]">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22C55E]" />
          <span>
            Admin Session Active ({hasFirestoreAdmin ? 'Google Cloud Admin' : 'Server Passcode Session'})
            {authSession?.email ? ` · ${authSession.email}` : ''}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('pdf-uploads');
              setSearchParams({ tab: 'pdf-uploads' }, { replace: true });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-3 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload PDFs (Textbooks / Notes / Papers)</span>
          </button>
          {authSession?.viaPasscode && (
            <button
              type="button"
              onClick={lockAdminSession}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E3554] bg-[#12243A] px-3 py-1.5 text-xs font-semibold text-[#A8B7CA] hover:text-white"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lock Admin</span>
            </button>
          )}
        </div>
      </div>

      {loadingOverview && !overview && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-[#1E3554] dark:bg-[#12243A] dark:text-[#A8B7CA]">
          Loading Admin Console data...
        </div>
      )}
      {/* Top KPI Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500">Registered Students</p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{overview?.totalUsers ?? 0}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500">Published Textbooks / Papers</p>
          <p className="mt-1 font-mono text-2xl font-bold text-blue-600 tabular-nums">
            {allTextbooks.length} / {allPapers.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500">Active MCQs / Q&amp;A</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#28C7F7] tabular-nums">
            {allMcqs.length} / {allSolvedQa.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1E3554] dark:bg-[#12243A]">
          <p className="text-xs text-slate-500">Total AI Tutor Queries</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-500 tabular-nums">
            {overview?.aiUsage?.totalRequests ?? 0}
          </p>
        </div>
      </div>

      {/* Tab Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-[#1E3554] dark:bg-[#12243A]">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'overview', label: 'Coverage & Papers', icon: Shield },
            { id: 'pdf-uploads', label: 'PDF Uploads & Queue', icon: Upload },
            { id: 'storage-health', label: 'Storage Health', icon: Activity },
            { id: 'bulk-import', label: 'Bulk Import & Coverage', icon: Plus },
            { id: 'syllabus', label: 'Syllabus Freshness', icon: ShieldCheck },
            { id: 'curriculum', label: 'Subjects, Chapters & Textbooks', icon: Layers },
            { id: 'notes-qa', label: '12-Part Notes & Q&A', icon: FileText },
            { id: 'quizzes', label: 'Question Bank & Daily Challenge', icon: ClipboardList },
            { id: 'exams', label: 'Exam Builder', icon: CalendarClock },
            { id: 'resources', label: 'Diagrams & Resources', icon: Atom },
            { id: 'gamification', label: 'XP & Badges', icon: Award },
            { id: 'settings', label: 'Settings & Logs', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            const alertCount =
              tab.id === 'pdf-uploads' ? jobStats.processing + jobStats.failed : 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id as AdminTab);
                  setSearchParams(tab.id === 'overview' ? {} : { tab: tab.id }, { replace: true });
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#28C7F7] text-[#07111F]'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-[#A8B7CA] dark:hover:bg-[#0D1B2D]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {alertCount > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono tabular-nums ${
                      activeTab === tab.id
                        ? 'bg-[#07111F] text-[#28C7F7]'
                        : jobStats.failed > 0
                        ? 'bg-rose-500 text-white'
                        : 'bg-[#28C7F7] text-[#07111F]'
                    }`}
                  >
                    {alertCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {statusMsg && <span className="text-xs font-semibold text-emerald-500">{statusMsg}</span>}
      </div>

      {activeTab === 'pdf-uploads' && (
        <AdminPdfUploadQueuePanel onFlash={flash} onError={setError} />
      )}

      {activeTab === 'storage-health' && (
        <AdminStorageHealthPanel />
      )}

      {activeTab === 'bulk-import' && (
        <AdminBulkImportPanel onFlash={flash} onError={setError} />
      )}

      {activeTab === 'syllabus' && (
        <AdminSyllabusFreshnessPanel onFlash={flash} />
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <AdminSystemStatusCard />
          {/* Student Activity Analytics */}
          {overview?.studentActivity && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
              <h3 className="font-display text-sm font-bold mb-3 flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#28C7F7]" />
                <span>Aggregate Student Activity</span>
              </h3>
              <div className="grid gap-3 sm:grid-cols-5 text-xs">
                <div className="rounded-xl border border-slate-200 dark:border-[#1E3554] p-3">
                  <p className="text-slate-500">Active Learners</p>
                  <p className="mt-1 font-mono text-lg font-bold">{overview.studentActivity.activeLearners}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#1E3554] p-3">
                  <p className="text-slate-500">Total Quiz Records</p>
                  <p className="mt-1 font-mono text-lg font-bold">{overview.studentActivity.totalQuizResults}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#1E3554] p-3">
                  <p className="text-slate-500">Total Saved Notes</p>
                  <p className="mt-1 font-mono text-lg font-bold">{overview.studentActivity.totalSavedNotes}</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#1E3554] p-3">
                  <p className="text-slate-500">Study Minutes Logged</p>
                  <p className="mt-1 font-mono text-lg font-bold">{overview.studentActivity.totalStudyMinutes}m</p>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-[#1E3554] p-3">
                  <p className="text-slate-500">AI Threads Saved</p>
                  <p className="mt-1 font-mono text-lg font-bold">{overview.studentActivity.totalConversations}</p>
                </div>
              </div>
            </div>
          )}

          {/* Content Coverage Matrix */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
            <h3 className="font-display text-base font-bold">
              Sindh Board Class 9 &amp; 10 Content Coverage Matrix
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#1E3554] text-slate-500">
                    <th className="py-2 pe-4">Subject</th>
                    <th className="py-2 pe-4">Classes</th>
                    <th className="py-2 pe-4">Textbooks</th>
                    <th className="py-2 pe-4">Chapters</th>
                    <th className="py-2 pe-4">Notes</th>
                    <th className="py-2 pe-4">MCQs</th>
                    <th className="py-2 pe-4">Short/Long Q&amp;A</th>
                    <th className="py-2">Papers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E3554]">
                  {allSubjects.map((sub) => (
                    <tr key={sub.id}>
                      <td className="py-2 pe-4 font-bold">{sub.name}</td>
                      <td className="py-2 pe-4 font-mono">{sub.classLevels.join(' & ')}</td>
                      <td className="py-2 pe-4 font-mono">
                        {allTextbooks.filter((tb) => tb.subject === sub.id).length}
                      </td>
                      <td className="py-2 pe-4 font-mono">
                        {allChapters.filter((ch) => ch.subject === sub.id).length}
                      </td>
                      <td className="py-2 pe-4 font-mono">
                        {adminNotes.filter((n) => n.subject === sub.id).length}
                      </td>
                      <td className="py-2 pe-4 font-mono">
                        {allMcqs.filter((m) => m.subject === sub.id).length}
                      </td>
                      <td className="py-2 pe-4 font-mono">
                        {allSolvedQa.filter((q) => q.subject === sub.id).length}
                      </td>
                      <td className="py-2 font-mono">
                        {allPapers.filter((p) => p.subject === sub.id).length}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {overview?.aiUsage && Object.keys(overview.aiUsage.bySubject).length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A]">
              <h3 className="font-display text-sm font-bold mb-3 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#28C7F7]" />
                <span>Aggregate AI Tutor Subject Activity</span>
              </h3>
              <div className="flex flex-wrap gap-2">
                {Object.entries(overview.aiUsage.bySubject).map(([sub, cnt]) => (
                  <span
                    key={sub}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 font-mono text-xs"
                  >
                    {sub}: <strong>{cnt}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Admin Direct Past Paper PDF Upload */}
          <form
            onSubmit={handleAdminAddPaper}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold">Upload Past Paper PDF</h3>
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                  Upload official or practice past papers up to 500 MB. Transfers continue in the background if you switch tabs or pages.
                </p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                required
                disabled={apUploading}
                placeholder="Paper Title (e.g. BSEK Class 10 Physics 2024)"
                value={apTitle}
                onChange={(e) => setApTitle(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <select
                value={apClass}
                disabled={apUploading}
                onChange={(e) => setApClass(e.target.value as ClassLevel)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="9">Class 9</option>
                <option value="10">Class 10</option>
              </select>
              <select
                value={apSubj}
                disabled={apUploading}
                onChange={(e) => setApSubj(e.target.value as SubjectId)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                {allSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={apBoard}
                disabled={apUploading}
                onChange={(e) => setApBoard(e.target.value as BoardName)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="BISE Hyderabad">BISE Hyderabad</option>
                <option value="BSEK Karachi">BSEK Karachi</option>
                <option value="Sindh Textbook Board">Sindh Textbook Board</option>
                <option value="Independent Archive">Independent Archive</option>
              </select>
              <select
                value={apType}
                disabled={apUploading}
                onChange={(e) => setApType(e.target.value as PaperExamType)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="Official Model Paper">Official Model Paper</option>
                <option value="Annual Past Paper">Annual Past Paper</option>
                <option value="Practice Paper">Practice Paper</option>
                <option value="Guess / Target Paper">Guess / Target Paper</option>
              </select>
              <select
                value={apVerif}
                disabled={apUploading}
                onChange={(e) => setApVerif(e.target.value as PaperVerificationStatus)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="verified-official">Official Board Resource</option>
                <option value="model-paper">Official Model Paper</option>
                <option value="practice-paper">Practice Paper</option>
                <option value="independent-archive">Independent Archive</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={2010}
                  max={2030}
                  disabled={apUploading}
                  value={apYear}
                  onChange={(e) => setApYear(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                />
                <select
                  value={apLang}
                  disabled={apUploading}
                  onChange={(e) => setApLang(e.target.value as MediumLanguage)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="English">English</option>
                  <option value="Urdu">Urdu</option>
                  <option value="Sindhi">Sindhi</option>
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium">Past Paper PDF File (≤ 500 MB)</label>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={apUploading}
                  onChange={handleApFileChange}
                  className="text-xs"
                />
                {apFile && (
                  <p className="text-[11px] text-emerald-500 tabular-nums">
                    Attached: {apFile.name} ({formatFileSizeMb(apFile.size)})
                  </p>
                )}
              </div>
              <input
                type="url"
                disabled={apUploading}
                placeholder="Or External PDF URL (optional)"
                value={apUrl}
                onChange={(e) => setApUrl(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
            <input
              type="text"
              disabled={apUploading}
              placeholder="Short description / notes (optional)"
              value={apDesc}
              onChange={(e) => setApDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            {apJob && apUploading && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-[#28C7F7] tabular-nums">
                  <span>
                    {formatFileSizeMb(apJob.uploadedBytes)} / {formatFileSizeMb(apJob.totalBytes)}
                    {apJob.speedMbps > 0 ? ` · ${apJob.speedMbps.toFixed(1)} MB/s` : ''}
                  </span>
                  <span>{apJob.percent}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#0D1B2D]">
                  <div className="h-full bg-[#28C7F7] transition-all" style={{ width: `${apJob.percent}%` }} />
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {apUploading && apJobId && (
                <button
                  type="button"
                  onClick={() => cancelUpload(apJobId)}
                  className="rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400"
                >
                  Cancel Upload
                </button>
              )}
              <button
                type="submit"
                disabled={apUploading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{apUploading ? 'Uploading in Background...' : 'Publish Past Paper'}</span>
              </button>
            </div>
          </form>

          {/* Bulk Multi-PDF Past Paper Upload Queue */}
          <form
            onSubmit={handleStartBulkPaperUpload}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold">Bulk Past Paper PDF Queue</h3>
                <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                  Select multiple Class 9/10 PDFs at once (2010–present). Years are auto-detected from filenames and uploaded in the background.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-700 dark:text-[#28C7F7]">
                <Plus className="h-3.5 w-3.5" />
                <span>Select Multiple PDFs</span>
                <input
                  type="file"
                  multiple
                  accept="application/pdf,.pdf"
                  onChange={handleSelectBulkPapers}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              <select
                value={bulkClass}
                onChange={(e) => setBulkClass(e.target.value as ClassLevel)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="9">Class 9</option>
                <option value="10">Class 10</option>
              </select>
              <select
                value={bulkSubj}
                onChange={(e) => setBulkSubj(e.target.value as SubjectId)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                {allSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={bulkBoard}
                onChange={(e) => setBulkBoard(e.target.value as BoardName)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="BISE Hyderabad">BISE Hyderabad</option>
                <option value="BSEK Karachi">BSEK Karachi</option>
                <option value="Sindh Textbook Board">Sindh Textbook Board</option>
                <option value="Independent Archive">Independent Archive</option>
              </select>
              <select
                value={bulkType}
                onChange={(e) => setBulkType(e.target.value as PaperExamType)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="Annual Past Paper">Annual Past Paper</option>
                <option value="Official Model Paper">Official Model Paper</option>
                <option value="Practice Paper">Practice Paper</option>
                <option value="Guess / Target Paper">Guess / Target Paper</option>
              </select>
              <select
                value={bulkVerif}
                onChange={(e) => setBulkVerif(e.target.value as PaperVerificationStatus)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="verified-official">Official Board Resource</option>
                <option value="model-paper">Official Model Paper</option>
                <option value="practice-paper">Practice Paper</option>
                <option value="independent-archive">Independent Archive</option>
              </select>
              <select
                value={bulkLang}
                onChange={(e) => setBulkLang(e.target.value as MediumLanguage)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="English">English</option>
                <option value="Urdu">Urdu</option>
                <option value="Sindhi">Sindhi</option>
              </select>
            </div>

            {bulkFiles.length > 0 && (
              <div className="space-y-2 border-t border-slate-100 dark:border-[#1E3554] pt-3">
                {bulkFiles.map((item, idx) => (
                  <div
                    key={`${item.file.name}-${idx}`}
                    className="grid gap-2 sm:grid-cols-12 items-center rounded-lg border border-slate-200 dark:border-[#1E3554] p-2 text-xs"
                  >
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => {
                        const next = [...bulkFiles];
                        next[idx] = { ...item, title: e.target.value };
                        setBulkFiles(next);
                      }}
                      className="sm:col-span-7 rounded border border-slate-200 dark:border-[#1E3554] bg-transparent px-2 py-1"
                    />
                    <input
                      type="number"
                      min={2010}
                      max={2030}
                      value={item.year}
                      onChange={(e) => {
                        const next = [...bulkFiles];
                        next[idx] = { ...item, year: Number(e.target.value) || 2024 };
                        setBulkFiles(next);
                      }}
                      className="sm:col-span-2 rounded border border-slate-200 dark:border-[#1E3554] bg-transparent px-2 py-1 font-mono"
                    />
                    <span className="sm:col-span-2 font-mono text-[11px] text-slate-500 truncate">
                      {formatFileSizeMb(item.file.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setBulkFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 text-rose-500 text-right font-semibold"
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkFiles([])}
                    className="rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs font-semibold"
                  >
                    Clear Queue
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-1.5 text-xs font-bold text-[#07111F]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Start {bulkFiles.length} Background Upload(s)</span>
                  </button>
                </div>
              </div>
            )}
          </form>

          {/* Upload & Verification Management */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold">
                Uploaded Past Paper Moderation ({overview?.customPapers.length ?? 0})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={paperModFilter}
                  onChange={(e) => setPaperModFilter(e.target.value as 'all' | ContentStatus)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="all">All Statuses</option>
                  {WORKFLOW_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      Filter: {st}
                    </option>
                  ))}
                </select>
                {(overview?.customPapers || []).some((p) => (p.contentStatus || 'published') !== 'published') && (
                  <button
                    type="button"
                    disabled={batchModerating}
                    onClick={() => void handleBatchPublishPapers()}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                  >
                    {batchModerating ? 'Publishing...' : 'Publish All Pending'}
                  </button>
                )}
              </div>
            </div>
            {!overview?.customPapers.length ? (
              <p className="text-xs text-slate-500">No uploaded papers yet.</p>
            ) : (
              <div className="space-y-2.5">
                {overview.customPapers
                  .filter((p) => paperModFilter === 'all' || (p.contentStatus || 'published') === paperModFilter)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 dark:border-[#1E3554] p-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{p.title}</p>
                        <p className="text-slate-500">
                          {p.board} · Class {p.classLevel} · Status:{' '}
                          <span className="font-mono">{p.verificationStatus}</span> · Workflow:{' '}
                          <span className="font-mono">{p.contentStatus || 'published'}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={p.contentStatus || 'published'}
                          onChange={(e) =>
                            verifyPaper(p.id, p.verificationStatus, e.target.value as ContentStatus)
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                        >
                          {WORKFLOW_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => verifyPaper(p.id, 'verified-official', 'published')}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 px-2.5 py-1 text-emerald-700 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Mark Official</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePaper(p.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 py-1 text-rose-600 dark:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Contact Messages */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
            <h3 className="font-display text-base font-bold">Student &amp; Educator Feedback</h3>
            {!overview?.contactMessages.length ? (
              <p className="text-xs text-slate-500">No contact messages submitted yet.</p>
            ) : (
              <div className="space-y-2">
                {overview.contactMessages.map((msg) => (
                  <div key={msg.id} className="rounded-xl border border-slate-100 dark:border-[#1E3554] p-3 text-xs">
                    <p className="font-bold">
                      {msg.name} ({msg.email})
                    </p>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">{msg.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'curriculum' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Add Subject & Chapter */}
          <div className="lg:col-span-6 space-y-6">
            <form
              onSubmit={handleAddSubject}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
            >
              <h3 className="font-display text-base font-bold">Add Custom Curriculum Subject</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  placeholder="Subject Name"
                  value={subjName}
                  onChange={(e) => setSubjName(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                />
                <input
                  type="text"
                  placeholder="Urdu Name"
                  value={subjNameUr}
                  onChange={(e) => setSubjNameUr(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                />
                <input
                  type="text"
                  placeholder="Code (e.g. ENG)"
                  value={subjCode}
                  onChange={(e) => setSubjCode(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={subjCat}
                  onChange={(e) => setSubjCat(e.target.value as 'science' | 'math-lang' | 'compulsory')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="science">Science</option>
                  <option value="math-lang">Math &amp; Languages</option>
                  <option value="compulsory">Compulsory</option>
                </select>
                <select
                  value={subjClasses}
                  onChange={(e) => setSubjClasses(e.target.value as 'both' | '9' | '10')}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="both">Class 9 &amp; 10</option>
                  <option value="9">Class 9 Only</option>
                  <option value="10">Class 10 Only</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Subject</span>
              </button>

              {(overview?.customSubjects || []).length > 0 && (
                <div className="space-y-1.5 pt-2">
                  {overview?.customSubjects?.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs"
                    >
                      <span>{s.name} ({s.code})</span>
                      <button type="button" onClick={() => handleDeleteSubject(s.id)} className="text-rose-500">
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </form>

            <form
              onSubmit={handleAddChapter}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
            >
              <h3 className="font-display text-base font-bold">Add Syllabus Chapter</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  value={chapClass}
                  onChange={(e) => setChapClass(e.target.value as ClassLevel)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  <option value="9">Class 9</option>
                  <option value="10">Class 10</option>
                </select>
                <select
                  value={chapSubj}
                  onChange={(e) => setChapSubj(e.target.value as SubjectId)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {allSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={chapNum}
                  onChange={(e) => setChapNum(Number(e.target.value) || 1)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Chapter Title (English)"
                value={chapTitle}
                onChange={(e) => setChapTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <input
                type="text"
                placeholder="Urdu Title (optional)"
                value={chapTitleUr}
                onChange={(e) => setChapTitleUr(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="Chapter summary..."
                value={chapSummary}
                onChange={(e) => setChapSummary(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  value={chapStatus}
                  onChange={(e) => setChapStatus(e.target.value as ContentStatus)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                >
                  {WORKFLOW_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      Workflow: {st}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F]"
                >
                  Publish Chapter
                </button>
              </div>
              {(overview?.customChapters || []).length > 0 && (
                <div className="space-y-1.5 pt-2">
                  {overview?.customChapters?.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs"
                    >
                      <span className="truncate">Ch {ch.number}: {ch.title}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          value={ch.contentStatus || 'published'}
                          onChange={(e) => handleChapterStatus(ch.id, e.target.value as ContentStatus)}
                          className="rounded border border-slate-200 dark:border-[#1E3554] bg-transparent px-1.5 py-0.5 text-[11px]"
                        >
                          {WORKFLOW_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                        <button type="button" onClick={() => handleDeleteChapter(ch.id)} className="text-rose-500">
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>

          {/* Add / Upload Textbook */}
          <form
            onSubmit={handleAddTextbook}
            className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
          >
            <h3 className="font-display text-base font-bold">Publish STBB Textbook &amp; PDF</h3>
            <input
              type="text"
              required
              placeholder="Textbook Title (e.g. Sindh Board Class 10 Biology)"
              value={tbTitle}
              onChange={(e) => setTbTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={tbClass}
                onChange={(e) => setTbClass(e.target.value as ClassLevel)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="9">Class 9</option>
                <option value="10">Class 10</option>
              </select>
              <select
                value={tbSubj}
                onChange={(e) => setTbSubj(e.target.value as SubjectId)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                {allSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={tbLang}
                onChange={(e) => setTbLang(e.target.value as MediumLanguage)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="English">English</option>
                <option value="Urdu">Urdu</option>
                <option value="Sindhi">Sindhi</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="Edition / Publisher"
              value={tbEdition}
              onChange={(e) => setTbEdition(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <input
              type="url"
              placeholder="Official STBB Portal URL (optional, https://ebooks.stbb.edu.pk/...)"
              value={tbOfficialUrl}
              onChange={(e) => setTbOfficialUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <textarea
              rows={2}
              placeholder="Textbook overview..."
              value={tbDesc}
              onChange={(e) => setTbDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <textarea
              rows={3}
              placeholder="Chapters list (one chapter title per line)"
              value={tbChaptersRaw}
              onChange={(e) => setTbChaptersRaw(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium">Optional Official PDF Upload (≤ 500 MB)</label>
              <input
                type="file"
                accept="application/pdf,.pdf"
                disabled={tbUploading}
                onChange={handleTbFileChange}
                className="text-xs"
              />
              {tbPdfFile && (
                <p className="text-[11px] text-emerald-500 tabular-nums">
                  Attached: {tbPdfFile.name} ({formatFileSizeMb(tbPdfFile.size)})
                </p>
              )}
              {tbJob && tbUploading && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-semibold text-[#28C7F7] tabular-nums">
                    <span>
                      {formatFileSizeMb(tbJob.uploadedBytes)} / {formatFileSizeMb(tbJob.totalBytes)}
                      {tbJob.speedMbps > 0 ? ` · ${tbJob.speedMbps.toFixed(1)} MB/s` : ''}
                    </span>
                    <span>{tbJob.percent}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#0D1B2D]">
                    <div className="h-full bg-[#28C7F7] transition-all" style={{ width: `${tbJob.percent}%` }} />
                  </div>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                value={tbStatus}
                onChange={(e) => setTbStatus(e.target.value as ContentStatus)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                {WORKFLOW_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    Workflow: {st}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                {tbUploading && tbJobId && (
                  <button
                    type="button"
                    onClick={() => cancelUpload(tbJobId)}
                    className="rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400"
                  >
                    Cancel Upload
                  </button>
                )}
                <button
                  type="submit"
                  disabled={tbUploading}
                  className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] disabled:opacity-50"
                >
                  {tbUploading ? 'Uploading in Background...' : 'Publish Textbook'}
                </button>
              </div>
            </div>

            {(overview?.textbooks || []).length > 0 && (
              <div className="space-y-2 border-t border-slate-100 dark:border-[#1E3554] pt-3">
                <p className="text-xs font-bold">Admin Textbooks ({overview?.textbooks?.length})</p>
                {overview?.textbooks?.map((tb) => (
                  <div
                    key={tb.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 text-xs"
                  >
                    <span className="truncate font-semibold">{tb.title}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={tb.contentStatus}
                        onChange={(e) => handleTextbookStatus(tb.id, e.target.value as ContentStatus)}
                        className="rounded border border-slate-200 dark:border-[#1E3554] bg-transparent px-1.5 py-0.5 text-[11px]"
                      >
                        {WORKFLOW_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <button type="button" onClick={() => handleDeleteTextbook(tb.id)} className="text-rose-500">
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {activeTab === 'notes-qa' && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* 12-Section Structured Note Form */}
          <form
            onSubmit={handleAddStructuredNote}
            className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
          >
            <h3 className="font-display text-base font-bold">Publish 12-Section Sindh Board Study Note</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={noteClass}
                onChange={(e) => setNoteClass(e.target.value as ClassLevel)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="9">Class 9</option>
                <option value="10">Class 10</option>
              </select>
              <select
                value={noteSubj}
                onChange={(e) => setNoteSubj(e.target.value as SubjectId)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                {allSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={noteLang}
                onChange={(e) => setNoteLang(e.target.value as MediumLanguage)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="English">English</option>
                <option value="Urdu">Urdu</option>
                <option value="Sindhi">Sindhi</option>
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Note Title (e.g. Gaseous Exchange Full Guide)"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <input
                type="text"
                placeholder="Chapter Label"
                value={noteChapter}
                onChange={(e) => setNoteChapter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <textarea
                rows={2}
                placeholder="1. Overview"
                value={noteOverview}
                onChange={(e) => setNoteOverview(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="2. Key Concepts (one per line)"
                value={noteKeyConcepts}
                onChange={(e) => setNoteKeyConcepts(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="3. Definitions (Term: Meaning per line)"
                value={noteDefinitions}
                onChange={(e) => setNoteDefinitions(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="4. Detailed Explanations"
                value={noteExplanations}
                onChange={(e) => setNoteExplanations(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="5. Key Formulas / Reactions (one per line)"
                value={noteFormulas}
                onChange={(e) => setNoteFormulas(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="6. Solved Examples / Numericals"
                value={noteSolvedEx}
                onChange={(e) => setNoteSolvedEx(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="7. Short Questions (Question | Answer per line)"
                value={noteShortQa}
                onChange={(e) => setNoteShortQa(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="8. Long Questions (Question | Outline per line)"
                value={noteLongQa}
                onChange={(e) => setNoteLongQa(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="9. MCQ High-Yield Points (one per line)"
                value={noteMcqs}
                onChange={(e) => setNoteMcqs(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="10. Diagrams to Practice (one per line)"
                value={noteDiagrams}
                onChange={(e) => setNoteDiagrams(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="11. Common Mistakes (one per line)"
                value={noteMistakes}
                onChange={(e) => setNoteMistakes(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <textarea
                rows={2}
                placeholder="12. Quick Revision Summary Sheet"
                value={noteRevision}
                onChange={(e) => setNoteRevision(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <select
                value={noteStatus}
                onChange={(e) => setNoteStatus(e.target.value as ContentStatus)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                {WORKFLOW_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    Workflow: {st}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F]"
              >
                Publish Structured Note
              </button>
            </div>

            {(overview?.adminNotes || []).length > 0 && (
              <div className="space-y-1.5 border-t border-slate-100 dark:border-[#1E3554] pt-3">
                {overview?.adminNotes?.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs"
                  >
                    <span className="truncate font-semibold">{n.title}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={n.contentStatus}
                        onChange={(e) => handleNoteStatus(n.id, e.target.value as ContentStatus)}
                        className="rounded border border-slate-200 dark:border-[#1E3554] bg-transparent px-1.5 py-0.5 text-[11px]"
                      >
                        {WORKFLOW_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <button type="button" onClick={() => handleDeleteStructuredNote(n.id)} className="text-rose-500">
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* Short & Long Q&A Publisher */}
          <form
            onSubmit={handleAddShortLong}
            className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
          >
            <h3 className="font-display text-base font-bold">Add Board Short / Long Q&amp;A</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={qaClass}
                onChange={(e) => setQaClass(e.target.value as ClassLevel)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="9">Class 9</option>
                <option value="10">Class 10</option>
              </select>
              <select
                value={qaSubj}
                onChange={(e) => setQaSubj(e.target.value as SubjectId)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                {allSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={qaType}
                onChange={(e) => {
                  const tp = e.target.value as 'short' | 'long';
                  setQaType(tp);
                  setQaMarks(tp === 'long' ? 8 : 4);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                <option value="short">Short (Sec B)</option>
                <option value="long">Long (Sec C)</option>
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                placeholder="Chapter Title"
                value={qaChapterTitle}
                onChange={(e) => setQaChapterTitle(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
              <input
                type="number"
                min={1}
                max={20}
                value={qaMarks}
                onChange={(e) => setQaMarks(Number(e.target.value) || 4)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
            <textarea
              required
              rows={2}
              placeholder="Board Question..."
              value={qaQuestion}
              onChange={(e) => setQaQuestion(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <textarea
              required
              rows={4}
              placeholder="Model Answer with marking headings..."
              value={qaAnswer}
              onChange={(e) => setQaAnswer(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <input
              type="text"
              placeholder="Board Style Tip (optional)"
              value={qaTip}
              onChange={(e) => setQaTip(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={qaStatus}
                onChange={(e) => setQaStatus(e.target.value as ContentStatus)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              >
                {WORKFLOW_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    Workflow: {st}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F]"
              >
                Publish Q&amp;A
              </button>
            </div>

            {(overview?.shortLongQuestions || []).length > 0 && (
              <div className="space-y-1.5 border-t border-slate-100 dark:border-[#1E3554] pt-3">
                {overview?.shortLongQuestions?.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-1.5 text-xs"
                  >
                    <span className="truncate font-semibold">[{q.type.toUpperCase()}] {q.question}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={q.contentStatus || 'published'}
                        onChange={(e) => handleShortLongStatus(q.id, e.target.value as ContentStatus)}
                        className="rounded border border-slate-200 dark:border-[#1E3554] bg-transparent px-1.5 py-0.5 text-[11px]"
                      >
                        {WORKFLOW_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                      <button type="button" onClick={() => handleDeleteShortLong(q.id)} className="text-rose-500">
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {activeTab === 'quizzes' && (
        <div className="space-y-6">
          <AdminQuestionBankPanel
            authToken={authSession?.token}
            hasFirestoreAdmin={hasFirestoreAdmin}
            onSyncMcqToFirestore={
              hasFirestoreAdmin
                ? async (mcq) => {
                    await adminUpsertCuratedDoc('adminMcqs', mcq.id, { ...mcq });
                  }
                : undefined
            }
            onDeleteMcqFromFirestore={
              hasFirestoreAdmin
                ? async (id) => {
                    await adminDeleteCuratedDoc('adminMcqs', id);
                  }
                : undefined
            }
            onSyncQaToFirestore={
              hasFirestoreAdmin
                ? async (qa) => {
                    await adminUpsertCuratedDoc('shortLongQuestions', qa.id, { ...qa });
                  }
                : undefined
            }
            onDeleteQaFromFirestore={
              hasFirestoreAdmin
                ? async (id) => {
                    await adminDeleteCuratedDoc('shortLongQuestions', id);
                  }
                : undefined
            }
            onFlash={flash}
            onError={setError}
          />

          {/* Daily Challenge Override */}
          <form
            onSubmit={handleSaveDailyChallenge}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
          >
            <h3 className="font-display text-base font-bold">Today’s Daily Challenge ({today})</h3>
            <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
              Select up to 5 featured MCQs to override today’s auto-selected Daily Challenge, or leave empty to use automatic deterministic selection.
            </p>
            <input
              type="text"
              placeholder="Featured Title (e.g. Pre-Board Biology Sprint)"
              value={dcTitle}
              onChange={(e) => setDcTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <div className="max-h-72 overflow-y-auto space-y-1.5 rounded-xl border border-slate-200 dark:border-[#1E3554] p-2.5">
              {allMcqs.slice(0, 40).map((q) => {
                const checked = dcSelectedIds.includes(q.id);
                return (
                  <label key={q.id} className="flex items-start gap-2 text-xs cursor-pointer p-1 hover:bg-slate-50 dark:hover:bg-[#0D1B2D] rounded">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setDcSelectedIds((prev) =>
                          checked ? prev.filter((x) => x !== q.id) : prev.length < 5 ? [...prev, q.id] : prev
                        );
                      }}
                    />
                    <span className="line-clamp-1">
                      <strong>[{q.subject.toUpperCase()} {q.classLevel}]</strong> {q.question}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-slate-500">{dcSelectedIds.length}/5 selected</span>
              <button
                type="submit"
                className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
              >
                Save Daily Challenge
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'exams' && (
        <AdminExamBuilderPanel
          authToken={authSession?.token}
          onFlash={flash}
          onError={setError}
        />
      )}

      {activeTab === 'gamification' && gamConfig && (
        <form
          onSubmit={handleSaveGamification}
          className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5"
        >
          <h3 className="font-display text-base font-bold">Gamification XP &amp; Achievement Rules</h3>
          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold mb-1">XP per Chapter</label>
              <input
                type="number"
                value={gamConfig.xpPerChapter}
                onChange={(e) => setGamConfig({ ...gamConfig, xpPerChapter: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">XP per Quiz Correct</label>
              <input
                type="number"
                value={gamConfig.xpPerQuizCorrect}
                onChange={(e) => setGamConfig({ ...gamConfig, xpPerQuizCorrect: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">XP per Daily Correct</label>
              <input
                type="number"
                value={gamConfig.xpPerDailyCorrect}
                onChange={(e) => setGamConfig({ ...gamConfig, xpPerDailyCorrect: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Default Weekly Goal</label>
              <input
                type="number"
                value={gamConfig.weeklyXpGoalDefault}
                onChange={(e) => setGamConfig({ ...gamConfig, weeklyXpGoalDefault: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold">Achievement Badge Rules</p>
            {gamConfig.achievementRules.map((rule, idx) => (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#1E3554] p-3 text-xs"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) => {
                      const next = [...gamConfig.achievementRules];
                      next[idx] = { ...rule, enabled: e.target.checked };
                      setGamConfig({ ...gamConfig, achievementRules: next });
                    }}
                  />
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{rule.title}</p>
                    <p className="text-slate-500">{rule.description}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-slate-500">Bonus XP:</span>
                  <input
                    type="number"
                    value={rule.xpBonus}
                    onChange={(e) => {
                      const next = [...gamConfig.achievementRules];
                      next[idx] = { ...rule, xpBonus: Number(e.target.value) || 0 };
                      setGamConfig({ ...gamConfig, achievementRules: next });
                    }}
                    className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="submit"
            className="rounded-lg bg-[#28C7F7] px-5 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
          >
            Save Gamification Settings
          </button>
        </form>
      )}

      {activeTab === 'resources' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Chapter Resources */}
          <form
            onSubmit={handleAddChapterResource}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
          >
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#28C7F7]" />
              <span>Chapter Study Resources</span>
            </h3>
            <select
              value={resChapterId}
              onChange={(e) => setResChapterId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              {allChapters.map((c) => (
                <option key={c.id} value={c.id}>
                  Class {c.classLevel} {c.subject.toUpperCase()} · {c.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Resource title (e.g. Past Paper Diagram Checklist)"
              value={resTitle}
              onChange={(e) => setResTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <textarea
              rows={2}
              placeholder="Concise summary or tip for students..."
              value={resDesc}
              onChange={(e) => setResDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <input
              type="url"
              placeholder="YouTube lecture or reference URL (https://...)"
              value={resUrl}
              onChange={(e) => setResUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <button
              type="submit"
              className="rounded-lg bg-saffron px-4 py-2 text-xs font-bold text-navy hover:bg-saffron-hover"
            >
              Add Chapter Resource
            </button>

            <div className="space-y-2 pt-2">
              {(overview?.chapterResources || []).map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-[#1E3554] p-2.5 text-xs">
                  <span className="truncate font-semibold flex items-center gap-2 min-w-0">
                    <span className="truncate">{r.title}</span>
                    {isYouTubeUrl(r.url) && (
                      <span className="shrink-0 text-[10px] font-bold text-danger">YouTube</span>
                    )}
                  </span>
                  <button type="button" onClick={() => handleDeleteChapterResource(r.id)} className="text-rose-500 shrink-0">
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </form>

          {/* Diagram Study Notes */}
          <form
            onSubmit={handleAddDiagramNote}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3"
          >
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <Atom className="h-4 w-4 text-[#28C7F7]" />
              <span>Diagram Study Notes</span>
            </h3>
            <select
              value={dNoteDiagramId}
              onChange={(e) => setDNoteDiagramId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            >
              {allDiagrams.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Note heading (e.g. Board Marking Rubric)"
              value={dNoteTitle}
              onChange={(e) => setDNoteTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <textarea
              required
              rows={3}
              placeholder="Study note displayed in Diagram Studio..."
              value={dNoteContent}
              onChange={(e) => setDNoteContent(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
            >
              Publish Diagram Note
            </button>

            <div className="space-y-2 pt-2">
              {(overview?.diagramNotes || []).map((n) => (
                <div key={n.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 dark:border-[#1E3554] p-2.5 text-xs">
                  <span className="truncate font-semibold">{n.title}</span>
                  <button type="button" onClick={() => handleDeleteDiagramNote(n.id)} className="text-rose-500">
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </form>
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveSettings}
            className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
          >
            <h3 className="font-display text-base font-bold">Platform Announcements &amp; Controls</h3>
            <div>
              <label className="block text-xs font-semibold mb-1">Global Announcement Banner</label>
              <input
                type="text"
                placeholder="e.g. BSEK Karachi Annual Model Papers updated for 2026!"
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Maintenance Notice (optional)</label>
              <input
                type="text"
                placeholder="Leave empty when operating normally"
                value={maintenanceNotice}
                onChange={(e) => setMaintenanceNotice(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Max AI Requests Per Minute (Per User / IP)</label>
              <input
                type="number"
                min={5}
                max={200}
                value={maxAiPerMin}
                onChange={(e) => setMaxAiPerMin(Math.min(200, Math.max(5, Number(e.target.value) || 25)))}
                className="w-40 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-[#1E3554] dark:bg-[#0D1B2D]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input type="checkbox" checked={allowUploads} onChange={(e) => setAllowUploads(e.target.checked)} />
              <span>Enable PDF upload shortcuts for verified administrators (student PDF uploads remain locked)</span>
            </label>
            <button
              type="submit"
              className="rounded-lg bg-[#28C7F7] px-5 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
            >
              Save Platform Settings
            </button>
          </form>

          {/* System Error Logs */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1E3554] dark:bg-[#12243A] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <span>Recent System Logs ({overview?.systemErrors?.length ?? 0})</span>
              </h3>
              {(overview?.systemErrors?.length ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={handleClearSystemErrors}
                  className="text-xs font-semibold text-rose-500 hover:underline"
                >
                  Clear Logs
                </button>
              )}
            </div>
            {!overview?.systemErrors?.length ? (
              <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">No backend errors logged.</p>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2">
                {overview.systemErrors.map((err) => (
                  <div
                    key={err.id}
                    className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs"
                  >
                    <p className="font-mono text-[11px] font-bold text-amber-400">
                      {err.route} · {err.timestamp.slice(0, 19).replace('T', ' ')}
                    </p>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-200">{err.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
