import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useEdu } from './EduContext';
import { auth } from '../lib/firebase';
import {
  adminDeleteCuratedDoc,
  deletePdfJobFromFirestore,
  publishPaperToFirestore,
  publishTextbookToFirestore,
  publishUploadedNoteToFirestore,
  syncPdfJobToFirestore,
} from '../lib/firestoreStore';
import type {
  BoardName,
  ClassLevel,
  ContentStatus,
  MediumLanguage,
  PaperExamType,
  PaperVerificationStatus,
  PastPaper,
  PdfDocumentType,
  PdfUploadJob,
  PdfUploadStatus,
  SubjectId,
  TextbookRecord,
  UploadedNotePdf,
} from '../types/edu';
import {
  classifyPdfStorageError,
  deletePdfFromFirebaseStorage,
  isFirebaseStorageUnavailable,
  isFirebaseStorageUrl,
  uploadPdfToFirebaseStorage,
} from '../utils/firebaseStoragePdf';
import {
  computePdfFingerprint,
  deleteQueuedPdfBlob,
  formatFileSizeMb,
  getQueuedPdfBlob,
  initServerPdfJob,
  resumeChunkedPdfJob,
  saveQueuedPdfBlob,
  type PdfJobMetadataRequest,
} from '../utils/uploadTextbookPdf';

export type BackgroundUploadKind = 'textbook' | 'admin-textbook' | 'paper' | 'pdf-queue';
export type BackgroundUploadPhase = 'uploading' | 'finalizing' | 'completed' | 'error' | 'cancelled';

export interface BackgroundUploadJob {
  id: string;
  serverJobId?: string;
  fingerprint?: string;
  kind: BackgroundUploadKind;
  title: string;
  fileName: string;
  totalBytes: number;
  uploadedBytes: number;
  percent: number;
  speedMbps: number;
  status: PdfUploadStatus | 'Paused' | 'Cancelled';
  phase: BackgroundUploadPhase;
  detectedType?: PdfDocumentType;
  detectedClass?: ClassLevel;
  detectedSubject?: SubjectId;
  detectedYear?: number;
  pageCount?: number;
  error?: string;
  targetRoute: string;
  resultId?: string;
  resumableLocalBlob?: boolean;
  metadata?: PdfJobMetadataRequest;
  createdAt: number;
}

export interface TextbookBackgroundUploadInput {
  file: File;
  token?: string | null;
  targetBookId?: string;
  definitions?: Array<{ term: string; definition: string }>;
  title: string;
  titleUr?: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  language: MediumLanguage;
  edition: string;
  description: string;
  chaptersList: string[];
}

export interface AdminTextbookBackgroundUploadInput {
  file: File | null;
  adminToken: string;
  title: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  language: MediumLanguage;
  edition: string;
  description: string;
  officialPortalUrl?: string;
  chaptersList: string[];
  contentStatus: ContentStatus;
}

export interface PaperBackgroundUploadInput {
  file?: File | null;
  token?: string | null;
  targetPaperId?: string;
  title: string;
  subject: SubjectId;
  classLevel: ClassLevel;
  board: BoardName;
  year: number;
  examType: PaperExamType;
  verificationStatus: PaperVerificationStatus;
  language: MediumLanguage;
  solutionStatus: 'Solved' | 'Unsolved' | 'Marking Scheme';
  isRepeated: boolean;
  description: string;
  url?: string;
}

export interface LastCompletedUploadEvent {
  jobId: string;
  kind: BackgroundUploadKind;
  resultId?: string;
  completedAt: number;
}

export interface PdfJobStats {
  total: number;
  completed: number;
  processing: number;
  failed: number;
}

export interface UnifiedPdfQueueItemInput extends PdfJobMetadataRequest {
  file: File;
}

export interface ServerJobFilterParams {
  type?: string;
  classLevel?: string;
  subject?: string;
  year?: string;
  status?: string;
  q?: string;
}

interface UploadContextValue {
  uploads: BackgroundUploadJob[];
  lastCompletedUpload: LastCompletedUploadEvent | null;
  serverJobs: PdfUploadJob[];
  jobStats: PdfJobStats;
  loadingServerJobs: boolean;
  refreshServerJobs: (filters?: ServerJobFilterParams) => Promise<PdfUploadJob[]>;
  startUnifiedPdfUploads: (
    items: UnifiedPdfQueueItemInput[]
  ) => Promise<{ startedIds: string[]; errors: Array<{ fileName: string; message: string }> }>;
  retryServerPdfJob: (jobId: string, overrideFile?: File) => Promise<{ ok: boolean; error?: string; requiresFile?: boolean }>;
  deleteServerPdfJob: (jobId: string, keepDoc?: boolean) => Promise<void>;
  resumePendingClientUploads: () => Promise<void>;
  startTextbookUpload: (input: TextbookBackgroundUploadInput) => string;
  startAdminTextbookUpload: (input: AdminTextbookBackgroundUploadInput) => string;
  startPaperUpload: (input: PaperBackgroundUploadInput) => string;
  cancelUpload: (jobId: string) => void;
  dismissUpload: (jobId: string) => void;
  clearFinishedUploads: () => void;
}

const CLIENT_QUEUE_STORAGE_KEY = 'eb_pdf_upload_queue_v1';

interface ExtraPublishedFields {
  textbookExtra?: {
    titleUr?: string;
    edition?: string;
    officialPortalUrl?: string;
    chaptersList?: string[];
    definitions?: Array<{ term: string; definition: string }>;
    contentStatus?: ContentStatus;
  };
  paperExtra?: {
    examType?: PaperExamType;
    verificationStatus?: PaperVerificationStatus;
    solutionStatus?: 'Solved' | 'Unsolved' | 'Marking Scheme';
    isRepeated?: boolean;
    contentStatus?: ContentStatus;
  };
}

function targetRouteForJob(job: Pick<PdfUploadJob, 'detectedType' | 'requestedType' | 'publishedDocId'>): string {
  const docType = job.detectedType || (job.requestedType !== 'auto' ? job.requestedType : 'textbook');
  if (docType === 'past-paper') return '/app/papers';
  if (docType === 'notes') {
    return job.publishedDocId ? `/app/notes?note=${encodeURIComponent(job.publishedDocId)}` : '/app/notes';
  }
  return '/app/textbooks';
}

function phaseFromStatus(status: PdfUploadJob['status']): BackgroundUploadPhase {
  if (status === 'Completed') return 'completed';
  if (status === 'Failed') return 'error';
  if (status === 'Uploaded' || status === 'Processing') return 'finalizing';
  return 'uploading';
}

function loadStoredTrayJobs(): BackgroundUploadJob[] {
  try {
    const raw = localStorage.getItem(CLIENT_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is BackgroundUploadJob => Boolean(item && typeof item.id === 'string'))
      .slice(0, 30);
  } catch {
    return [];
  }
}

const UploadContext = createContext<UploadContextValue | null>(null);

export const UploadProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authSession, refreshDynamicContent, pushNotification } = useEdu();
  const [uploads, setUploads] = useState<BackgroundUploadJob[]>(() => loadStoredTrayJobs());
  const [lastCompletedUpload, setLastCompletedUpload] = useState<LastCompletedUploadEvent | null>(null);
  const [serverJobs, setServerJobs] = useState<PdfUploadJob[]>([]);
  const [jobStats, setJobStats] = useState<PdfJobStats>({ total: 0, completed: 0, processing: 0, failed: 0 });
  const [loadingServerJobs, setLoadingServerJobs] = useState(false);

  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const activeKeyByServerIdRef = useRef<Map<string, string>>(new Map());
  const syncedCompletedIdsRef = useRef<Set<string>>(new Set());
  const notifiedCompletedIdsRef = useRef<Set<string>>(new Set());
  const extraFieldsByJobIdRef = useRef<Map<string, ExtraPublishedFields>>(new Map());
  const liveFilesByJobIdRef = useRef<Map<string, File>>(new Map());
  const lastFilterRef = useRef<ServerJobFilterParams | undefined>(undefined);
  const uploadsRef = useRef<BackgroundUploadJob[]>(uploads);
  uploadsRef.current = uploads;

  const isAdmin = authSession?.role === 'admin';

  useEffect(() => {
    try {
      localStorage.setItem(CLIENT_QUEUE_STORAGE_KEY, JSON.stringify(uploads.slice(0, 30)));
    } catch {
      // ignore quota errors
    }
  }, [uploads]);

  const getFreshToken = useCallback(async (): Promise<string | null> => {
    if (authSession?.viaPasscode && authSession.token) {
      return authSession.token;
    }
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (idToken) return idToken;
    } catch {
      // fall through
    }
    return authSession?.token || null;
  }, [authSession?.token, authSession?.viaPasscode]);

  const hasActiveBrowserTransfer = uploads.some(
    (u) => u.phase === 'uploading' && (u.status === 'Pending' || u.status === 'Uploading')
  );

  useEffect(() => {
    if (!hasActiveBrowserTransfer) return;
    const handleBeforeUnload = (ev: BeforeUnloadEvent) => {
      ev.preventDefault();
      ev.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasActiveBrowserTransfer]);

  const patchJob = useCallback((jobId: string, patch: Partial<BackgroundUploadJob>) => {
    setUploads((prev) => prev.map((item) => (item.id === jobId ? { ...item, ...patch } : item)));
  }, []);

  const syncCompletedJobToFirestore = useCallback(
    async (job: PdfUploadJob) => {
      if (syncedCompletedIdsRef.current.has(job.id)) return;
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.emailVerified || !authSession?.isFirebaseAdmin) return;
      syncedCompletedIdsRef.current.add(job.id);

      try {
        let persistentPdfUrl = job.pdfUrl;
        let persistentStoredName = job.storedFileName;
        const alreadyInCloud = isFirebaseStorageUrl(job.pdfUrl);

        if (!alreadyInCloud) {
          const docType: PdfDocumentType =
            job.publishedCollection === 'papers'
              ? 'past-paper'
              : job.publishedCollection === 'uploadedNotes'
              ? 'notes'
              : job.detectedType || (job.requestedType !== 'auto' ? job.requestedType : 'textbook');

          const localFile =
            liveFilesByJobIdRef.current.get(job.id) ||
            (await getQueuedPdfBlob(job.id)) ||
            (job.fingerprint ? await getQueuedPdfBlob(job.fingerprint) : null);

          if (localFile && !isFirebaseStorageUnavailable()) {
            try {
              const cloudRes = await uploadPdfToFirebaseStorage(localFile, {
                docType,
                docId: job.publishedDocId || job.id,
                uploadedBy: currentUser.uid,
              });
              persistentPdfUrl = cloudRes.pdfUrl;
              persistentStoredName = cloudRes.storagePath;
              pushNotification({
                title: 'Cloud PDF Saved',
                message: `"${job.fileName}" is now stored persistently in Firebase Storage.`,
                category: 'system',
              });
            } catch (storageErr: unknown) {
              const classified = classifyPdfStorageError(storageErr);
              if (!classified.isCancelled) {
                pushNotification({
                  title: 'Stored on Server Disk',
                  message:
                    classified.isConfigurationIssue
                      ? 'Cloud storage is not enabled. This file is stored on the server and may be lost if the app restarts.'
                      : `${classified.userMessage} Keeping server PDF URL for now.`,
                  category: 'system',
                });
              }
            } finally {
              liveFilesByJobIdRef.current.delete(job.id);
            }
          } else if (localFile && isFirebaseStorageUnavailable()) {
            liveFilesByJobIdRef.current.delete(job.id);
            pushNotification({
              title: 'Stored on Server Disk',
              message:
                'Cloud storage is not enabled. This file is stored on the server and may be lost if the app restarts.',
              category: 'system',
            });
          }
        }

        const effectiveJob: PdfUploadJob = {
          ...job,
          ...(persistentPdfUrl ? { pdfUrl: persistentPdfUrl } : {}),
          ...(persistentStoredName ? { storedFileName: persistentStoredName } : {}),
        };

        await syncPdfJobToFirestore(currentUser.uid, effectiveJob);

        const extra = extraFieldsByJobIdRef.current.get(job.id);
        if (job.publishedCollection === 'textbooks' && job.publishedDocId) {
          const contentRes = await fetch('/api/content').then((r) => (r.ok ? r.json() : null)).catch(() => null);
          const found = Array.isArray(contentRes?.textbooks)
            ? (contentRes.textbooks as TextbookRecord[]).find((tb) => tb.id === job.publishedDocId)
            : undefined;
          if (found) {
            await publishTextbookToFirestore(currentUser.uid, {
              ...found,
              ...(persistentPdfUrl ? { pdfUrl: persistentPdfUrl } : {}),
              ...(persistentStoredName ? { storedFileName: persistentStoredName } : {}),
              titleUr: extra?.textbookExtra?.titleUr || found.titleUr || found.title,
              edition: extra?.textbookExtra?.edition || found.edition,
              officialPortalUrl: extra?.textbookExtra?.officialPortalUrl || found.officialPortalUrl,
              chaptersList:
                extra?.textbookExtra?.chaptersList && extra.textbookExtra.chaptersList.length > 0
                  ? extra.textbookExtra.chaptersList
                  : found.chaptersList,
              definitions:
                extra?.textbookExtra?.definitions && extra.textbookExtra.definitions.length > 0
                  ? extra.textbookExtra.definitions
                  : found.definitions,
              contentStatus: extra?.textbookExtra?.contentStatus || found.contentStatus || 'published',
            });
          }
        } else if (job.publishedCollection === 'papers' && job.publishedDocId) {
          const papersRes = await fetch('/api/papers').then((r) => (r.ok ? r.json() : null)).catch(() => null);
          const found = Array.isArray(papersRes?.papers)
            ? (papersRes.papers as PastPaper[]).find((p) => p.id === job.publishedDocId)
            : undefined;
          if (found) {
            await publishPaperToFirestore(currentUser.uid, {
              ...found,
              ...(persistentPdfUrl ? { url: persistentPdfUrl } : {}),
              ...(persistentStoredName ? { storedFileName: persistentStoredName } : {}),
              examType: extra?.paperExtra?.examType || found.examType,
              verificationStatus: extra?.paperExtra?.verificationStatus || found.verificationStatus,
              solutionStatus: extra?.paperExtra?.solutionStatus || found.solutionStatus,
              isRepeated: extra?.paperExtra?.isRepeated ?? found.isRepeated,
              contentStatus: extra?.paperExtra?.contentStatus || found.contentStatus || 'published',
            });
          }
        } else if (job.publishedCollection === 'uploadedNotes' && job.publishedDocId) {
          const contentRes = await fetch('/api/content').then((r) => (r.ok ? r.json() : null)).catch(() => null);
          const found = Array.isArray(contentRes?.uploadedNotes)
            ? (contentRes.uploadedNotes as UploadedNotePdf[]).find((n) => n.id === job.publishedDocId)
            : undefined;
          if (found) {
            await publishUploadedNoteToFirestore(currentUser.uid, {
              ...found,
              ...(persistentPdfUrl ? { pdfUrl: persistentPdfUrl } : {}),
              ...(persistentStoredName ? { storedFileName: persistentStoredName } : {}),
            });
          }
        }
      } catch {
        // Keep server publication authoritative even if Firestore background sync encounters an offline error
      }
    },
    [authSession?.isFirebaseAdmin, pushNotification]
  );

  const reconcileTrayWithServerJobs = useCallback(
    async (jobs: PdfUploadJob[]) => {
      const byId = new Map(jobs.map((j) => [j.id, j]));
      const newlyCompleted: PdfUploadJob[] = [];

      setUploads((prev) => {
        const next = prev.map((trayItem) => {
          const sJob = trayItem.serverJobId ? byId.get(trayItem.serverJobId) : byId.get(trayItem.id);
          if (!sJob) return trayItem;

          const isLocallyStreaming = controllersRef.current.has(trayItem.id);
          if (isLocallyStreaming && (sJob.status === 'Pending' || sJob.status === 'Uploading')) {
            return {
              ...trayItem,
              serverJobId: sJob.id,
              detectedType: sJob.detectedType,
              detectedClass: sJob.detectedClass,
              detectedSubject: sJob.detectedSubject,
              detectedYear: sJob.detectedYear,
            };
          }

          if (sJob.status === 'Completed' && trayItem.status !== 'Completed') {
            newlyCompleted.push(sJob);
          }

          const totalBytes = sJob.fileSizeBytes || trayItem.totalBytes || 1;
          const uploadedBytes = sJob.uploadedBytes ?? trayItem.uploadedBytes;
          const percent =
            sJob.status === 'Completed' || sJob.status === 'Uploaded' || sJob.status === 'Processing'
              ? 100
              : Math.min(99, Math.round((uploadedBytes / totalBytes) * 100));

          const pausedByUser = trayItem.status === 'Paused' && (sJob.status === 'Pending' || sJob.status === 'Uploading');

          return {
            ...trayItem,
            serverJobId: sJob.id,
            status: pausedByUser ? ('Paused' as const) : sJob.status,
            phase: pausedByUser ? 'cancelled' : phaseFromStatus(sJob.status),
            uploadedBytes,
            totalBytes,
            percent,
            detectedType: sJob.detectedType || trayItem.detectedType,
            detectedClass: sJob.detectedClass || trayItem.detectedClass,
            detectedSubject: sJob.detectedSubject || trayItem.detectedSubject,
            detectedYear: sJob.detectedYear || trayItem.detectedYear,
            pageCount: sJob.pageCount ?? trayItem.pageCount,
            resultId: sJob.publishedDocId || trayItem.resultId,
            targetRoute: targetRouteForJob(sJob),
            error: pausedByUser ? trayItem.error : sJob.errorMessage || undefined,
          };
        });
        return next;
      });

      // Also check any active processing jobs tracked in serverJobs even if tray was cleared earlier
      for (const sJob of jobs) {
        if (sJob.status === 'Completed' && activeKeyByServerIdRef.current.has(sJob.id)) {
          if (!newlyCompleted.some((x) => x.id === sJob.id)) {
            newlyCompleted.push(sJob);
          }
        }
      }

      if (newlyCompleted.length > 0) {
        await refreshDynamicContent();
        for (const completedJob of newlyCompleted) {
          void deleteQueuedPdfBlob(completedJob.id);
          if (completedJob.fingerprint) void deleteQueuedPdfBlob(completedJob.fingerprint);
          activeKeyByServerIdRef.current.delete(completedJob.id);

          if (!notifiedCompletedIdsRef.current.has(completedJob.id)) {
            notifiedCompletedIdsRef.current.add(completedJob.id);
            const trayMatch = uploadsRef.current.find(
              (u) => u.serverJobId === completedJob.id || u.id === completedJob.id
            );
            setLastCompletedUpload({
              jobId: completedJob.id,
              kind: trayMatch?.kind || 'pdf-queue',
              resultId: completedJob.publishedDocId,
              completedAt: Date.now(),
            });
            const typeLabel =
              completedJob.detectedType === 'past-paper'
                ? 'Past Paper'
                : completedJob.detectedType === 'notes'
                ? 'Study Notes'
                : 'Textbook';
            pushNotification({
              title: `${typeLabel} Processed`,
              message: `"${completedJob.requestedTitle || completedJob.fileName}" (${formatFileSizeMb(completedJob.fileSizeBytes)}${completedJob.pageCount ? ` · ${completedJob.pageCount} pages` : ''}) is now live & searchable.`,
              category: 'system',
            });
          }
          void syncCompletedJobToFirestore(completedJob);
        }
      }
    },
    [pushNotification, refreshDynamicContent, syncCompletedJobToFirestore]
  );

  const refreshServerJobs = useCallback(
    async (filters?: ServerJobFilterParams): Promise<PdfUploadJob[]> => {
      if (!isAdmin) {
        setServerJobs([]);
        setJobStats({ total: 0, completed: 0, processing: 0, failed: 0 });
        return [];
      }
      const effectiveFilters = filters ?? lastFilterRef.current;
      if (filters) lastFilterRef.current = filters;

      setLoadingServerJobs(true);
      try {
        const token = await getFreshToken();
        const params = new URLSearchParams();
        if (effectiveFilters?.type && effectiveFilters.type !== 'all') params.set('type', effectiveFilters.type);
        if (effectiveFilters?.classLevel && effectiveFilters.classLevel !== 'all') {
          params.set('classLevel', effectiveFilters.classLevel);
        }
        if (effectiveFilters?.subject && effectiveFilters.subject !== 'all') {
          params.set('subject', effectiveFilters.subject);
        }
        if (effectiveFilters?.year && effectiveFilters.year !== 'all') params.set('year', effectiveFilters.year);
        if (effectiveFilters?.status && effectiveFilters.status !== 'all') params.set('status', effectiveFilters.status);
        if (effectiveFilters?.q?.trim()) params.set('q', effectiveFilters.q.trim());

        const qs = params.toString();
        const res = await fetch(`/api/pdf-jobs${qs ? `?${qs}` : ''}`, {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!res.ok) return [];
        const data = (await res.json()) as { jobs?: PdfUploadJob[]; stats?: PdfJobStats };
        const jobsList = Array.isArray(data.jobs) ? data.jobs : [];
        // Update filtered jobs list for UI, and fetch unfiltered status if filters applied
        setServerJobs(jobsList);
        if (data.stats) setJobStats(data.stats);
        await reconcileTrayWithServerJobs(jobsList);
        return jobsList;
      } catch {
        return [];
      } finally {
        setLoadingServerJobs(false);
      }
    },
    [getFreshToken, isAdmin, reconcileTrayWithServerJobs]
  );

  const runChunkTransferForServerJob = useCallback(
    async (localJobId: string, serverJob: PdfUploadJob, file: File) => {
      if (controllersRef.current.has(localJobId)) return;
      const controller = new AbortController();
      controllersRef.current.set(localJobId, controller);
      activeKeyByServerIdRef.current.set(serverJob.id, localJobId);

      try {
        const finalizedOrProcessed = await resumeChunkedPdfJob(serverJob, file, {
          getToken: getFreshToken,
          signal: controller.signal,
          onProgress: (info) => {
            patchJob(localJobId, {
              serverJobId: serverJob.id,
              uploadedBytes: info.uploadedBytes,
              totalBytes: info.totalBytes,
              percent: info.percent,
              speedMbps: info.speedMbps,
              status: info.phase === 'finalizing' ? 'Uploaded' : 'Uploading',
              phase: info.phase,
              error: undefined,
            });
          },
        });

        patchJob(localJobId, {
          serverJobId: finalizedOrProcessed.id,
          uploadedBytes: finalizedOrProcessed.fileSizeBytes || file.size,
          totalBytes: finalizedOrProcessed.fileSizeBytes || file.size,
          percent: 100,
          status: finalizedOrProcessed.status,
          phase: phaseFromStatus(finalizedOrProcessed.status),
          detectedType: finalizedOrProcessed.detectedType,
          detectedClass: finalizedOrProcessed.detectedClass,
          detectedSubject: finalizedOrProcessed.detectedSubject,
          detectedYear: finalizedOrProcessed.detectedYear,
          pageCount: finalizedOrProcessed.pageCount,
          resultId: finalizedOrProcessed.publishedDocId,
          targetRoute: targetRouteForJob(finalizedOrProcessed),
          error: finalizedOrProcessed.errorMessage || undefined,
        });

        await refreshServerJobs();
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          patchJob(localJobId, {
            status: 'Paused',
            phase: 'cancelled',
            speedMbps: 0,
            error: 'Upload paused. Uploaded chunks are saved on the server—tap Resume anytime.',
          });
        } else {
          const msg = err instanceof Error ? err.message : 'Network interrupted while transferring chunks.';
          patchJob(localJobId, {
            status: 'Failed',
            phase: 'error',
            speedMbps: 0,
            error: msg,
          });
        }
      } finally {
        controllersRef.current.delete(localJobId);
      }
    },
    [getFreshToken, patchJob, refreshServerJobs]
  );

  const resumePendingClientUploads = useCallback(async () => {
    if (!isAdmin) return;
    const jobs = await refreshServerJobs();
    const serverById = new Map(jobs.map((j) => [j.id, j]));

    // 1. Resume existing tray jobs that have cached local blobs and haven't finished chunk transfer
    for (const item of uploadsRef.current) {
      if (controllersRef.current.has(item.id)) continue;
      if (item.status === 'Paused' || item.status === 'Cancelled' || item.status === 'Completed') continue;
      const sJob = item.serverJobId ? serverById.get(item.serverJobId) : undefined;
      if (sJob && (sJob.status === 'Pending' || sJob.status === 'Uploading')) {
        const blob =
          (await getQueuedPdfBlob(sJob.id)) || (item.fingerprint ? await getQueuedPdfBlob(item.fingerprint) : null);
        if (blob) {
          void runChunkTransferForServerJob(item.id, sJob, blob);
        }
      }
    }

    // 2. Also inspect server jobs not yet in tray (e.g., browser killed mid-upload before reload)
    for (const sJob of jobs) {
      if (sJob.status !== 'Pending' && sJob.status !== 'Uploading') continue;
      if (activeKeyByServerIdRef.current.has(sJob.id)) continue;
      const alreadyInTray = uploadsRef.current.some((u) => u.serverJobId === sJob.id || u.id === sJob.id);
      if (alreadyInTray) continue;

      const blob =
        (await getQueuedPdfBlob(sJob.id)) || (sJob.fingerprint ? await getQueuedPdfBlob(sJob.fingerprint) : null);
      if (!blob) continue;

      const restoredTrayItem: BackgroundUploadJob = {
        id: sJob.id,
        serverJobId: sJob.id,
        fingerprint: sJob.fingerprint,
        kind: 'pdf-queue',
        title: sJob.requestedTitle || sJob.fileName,
        fileName: sJob.fileName,
        totalBytes: sJob.fileSizeBytes,
        uploadedBytes: sJob.uploadedBytes,
        percent: sJob.fileSizeBytes > 0 ? Math.min(99, Math.round((sJob.uploadedBytes / sJob.fileSizeBytes) * 100)) : 0,
        speedMbps: 0,
        status: sJob.status,
        phase: 'uploading',
        targetRoute: targetRouteForJob(sJob),
        resumableLocalBlob: true,
        createdAt: Date.now(),
      };
      setUploads((prev) => [restoredTrayItem, ...prev.filter((u) => u.id !== sJob.id)]);
      void runChunkTransferForServerJob(sJob.id, sJob, blob);
    }
  }, [isAdmin, refreshServerJobs, runChunkTransferForServerJob]);

  // Initial load + online / mobile visibility recovery
  useEffect(() => {
    if (!isAdmin) return;
    void resumePendingClientUploads();
    const onOnline = () => {
      void resumePendingClientUploads();
    };
    const onVisibility = () => {
      if (!document.hidden) {
        void resumePendingClientUploads();
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isAdmin, resumePendingClientUploads]);

  // Poll server jobs every 2.5s only while active upload or server-side processing jobs exist
  const hasServerWork =
    serverJobs.some((j) => j.status === 'Pending' || j.status === 'Uploading' || j.status === 'Uploaded' || j.status === 'Processing') ||
    uploads.some((u) => u.status === 'Uploaded' || u.status === 'Processing');

  useEffect(() => {
    if (!isAdmin || !hasServerWork) return;
    const timer = window.setInterval(() => {
      void refreshServerJobs();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [hasServerWork, isAdmin, refreshServerJobs]);

  const enqueuePersistentPdfUpload = useCallback(
    async (
      localJobId: string,
      kind: BackgroundUploadKind,
      file: File,
      metadata: PdfJobMetadataRequest,
      extra?: ExtraPublishedFields
    ): Promise<{ ok: boolean; error?: string }> => {
      const fingerprint = computePdfFingerprint(file);
      const cachedInIdb = await saveQueuedPdfBlob(fingerprint, file);

      try {
        const { job: serverJob } = await initServerPdfJob(file, {
          ...metadata,
          getToken: getFreshToken,
        });

        await saveQueuedPdfBlob(serverJob.id, file);
        liveFilesByJobIdRef.current.set(serverJob.id, file);
        if (extra) {
          extraFieldsByJobIdRef.current.set(serverJob.id, extra);
        }

        const totalBytes = serverJob.fileSizeBytes || file.size;
        const pct = totalBytes > 0 ? Math.min(99, Math.round((serverJob.uploadedBytes / totalBytes) * 100)) : 0;

        patchJob(localJobId, {
          serverJobId: serverJob.id,
          fingerprint,
          uploadedBytes: serverJob.uploadedBytes,
          totalBytes,
          percent: pct,
          status: serverJob.status,
          phase: phaseFromStatus(serverJob.status),
          resumableLocalBlob: cachedInIdb,
          targetRoute: targetRouteForJob(serverJob),
          error: undefined,
        });

        await refreshServerJobs();
        void runChunkTransferForServerJob(localJobId, serverJob, file);
        return { ok: true };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Unable to initialize PDF upload on server.';
        patchJob(localJobId, {
          fingerprint,
          status: 'Failed',
          phase: 'error',
          resumableLocalBlob: cachedInIdb,
          error: message,
        });
        void refreshServerJobs();
        return { ok: false, error: message };
      }
    },
    [getFreshToken, patchJob, refreshServerJobs, runChunkTransferForServerJob]
  );

  const startUnifiedPdfUploads = useCallback(
    async (
      items: UnifiedPdfQueueItemInput[]
    ): Promise<{ startedIds: string[]; errors: Array<{ fileName: string; message: string }> }> => {
      const startedIds: string[] = [];
      const errors: Array<{ fileName: string; message: string }> = [];

      for (const item of items) {
        const localJobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const fingerprint = computePdfFingerprint(item.file);
        const trayEntry: BackgroundUploadJob = {
          id: localJobId,
          fingerprint,
          kind: 'pdf-queue',
          title: item.requestedTitle || item.file.name.replace(/\.pdf$/i, ''),
          fileName: item.file.name,
          totalBytes: item.file.size,
          uploadedBytes: 0,
          percent: 0,
          speedMbps: 0,
          status: 'Pending',
          phase: 'uploading',
          targetRoute: '/app/admin?tab=pdf-uploads',
          metadata: {
            requestedType: item.requestedType,
            requestedClass: item.requestedClass,
            requestedSubject: item.requestedSubject,
            requestedYear: item.requestedYear,
            requestedTitle: item.requestedTitle,
            requestedBoard: item.requestedBoard,
            requestedLanguage: item.requestedLanguage,
            requestedChapter: item.requestedChapter,
            requestedDescription: item.requestedDescription,
          },
          createdAt: Date.now(),
        };
        setUploads((prev) => [trayEntry, ...prev]);

        const res = await enqueuePersistentPdfUpload(localJobId, 'pdf-queue', item.file, item);
        if (res.ok) {
          startedIds.push(localJobId);
        } else {
          errors.push({ fileName: item.file.name, message: res.error || 'Upload initialization failed.' });
        }
      }

      return { startedIds, errors };
    },
    [enqueuePersistentPdfUpload]
  );

  const retryServerPdfJob = useCallback(
    async (
      jobId: string,
      overrideFile?: File
    ): Promise<{ ok: boolean; error?: string; requiresFile?: boolean }> => {
      // Allow retrying local pre-init failed tray entries as well
      const trayItem = uploadsRef.current.find((u) => u.id === jobId || u.serverJobId === jobId);
      const targetServerId = trayItem?.serverJobId || (jobId.startsWith('pdfjob-') ? jobId : undefined);

      if (!targetServerId && trayItem) {
        const fileToUse =
          overrideFile || (trayItem.fingerprint ? await getQueuedPdfBlob(trayItem.fingerprint) : null);
        if (!fileToUse) {
          return {
            ok: false,
            requiresFile: true,
            error: 'Please re-select the PDF file to resume initialization.',
          };
        }
        patchJob(trayItem.id, { status: 'Pending', phase: 'uploading', error: undefined });
        const res = await enqueuePersistentPdfUpload(
          trayItem.id,
          trayItem.kind,
          fileToUse,
          trayItem.metadata || { requestedTitle: trayItem.title }
        );
        return res;
      }

      if (!targetServerId) {
        return { ok: false, error: 'Upload job ID not found.' };
      }

      try {
        const token = await getFreshToken();
        const res = await fetch(`/api/pdf-jobs/${encodeURIComponent(targetServerId)}/retry`, {
          method: 'POST',
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = (await res.json().catch(() => ({}))) as {
          job?: PdfUploadJob;
          requiresChunkResume?: boolean;
          error?: string;
        };

        if (!res.ok || !data.job) {
          return { ok: false, error: data.error || 'Could not retry PDF job.' };
        }

        const updatedJob = data.job;
        const localId = trayItem?.id || updatedJob.id;

        if (data.requiresChunkResume) {
          const blob =
            overrideFile ||
            (await getQueuedPdfBlob(updatedJob.id)) ||
            (updatedJob.fingerprint ? await getQueuedPdfBlob(updatedJob.fingerprint) : null);
          if (!blob) {
            return {
              ok: false,
              requiresFile: true,
              error: 'Browser storage was cleared for this file. Please choose the PDF file again to resume remaining chunks.',
            };
          }
          await saveQueuedPdfBlob(updatedJob.id, blob);

          if (!trayItem) {
            setUploads((prev) => [
              {
                id: localId,
                serverJobId: updatedJob.id,
                fingerprint: updatedJob.fingerprint,
                kind: 'pdf-queue',
                title: updatedJob.requestedTitle || updatedJob.fileName,
                fileName: updatedJob.fileName,
                totalBytes: updatedJob.fileSizeBytes,
                uploadedBytes: updatedJob.uploadedBytes,
                percent: Math.min(99, Math.round((updatedJob.uploadedBytes / Math.max(1, updatedJob.fileSizeBytes)) * 100)),
                speedMbps: 0,
                status: updatedJob.status,
                phase: 'uploading',
                targetRoute: targetRouteForJob(updatedJob),
                resumableLocalBlob: true,
                createdAt: Date.now(),
              },
              ...prev,
            ]);
          } else {
            patchJob(localId, { status: updatedJob.status, phase: 'uploading', error: undefined });
          }
          void runChunkTransferForServerJob(localId, updatedJob, blob);
          await refreshServerJobs();
          return { ok: true };
        }

        // Server already has stored PDF file and re-queued it into Uploaded/Processing
        if (trayItem) {
          patchJob(trayItem.id, {
            status: updatedJob.status,
            phase: phaseFromStatus(updatedJob.status),
            error: undefined,
          });
        }
        await refreshServerJobs();
        return { ok: true };
      } catch (err: unknown) {
        return { ok: false, error: err instanceof Error ? err.message : 'Retry request failed.' };
      }
    },
    [enqueuePersistentPdfUpload, getFreshToken, patchJob, refreshServerJobs, runChunkTransferForServerJob]
  );

  const deleteServerPdfJob = useCallback(
    async (jobId: string, keepDoc = false) => {
      const token = await getFreshToken();
      const trayMatch = uploadsRef.current.find((u) => u.serverJobId === jobId || u.id === jobId);
      if (trayMatch) {
        const ctrl = controllersRef.current.get(trayMatch.id);
        if (ctrl) {
          ctrl.abort();
          controllersRef.current.delete(trayMatch.id);
        }
      }

      const res = await fetch(`/api/pdf-jobs/${encodeURIComponent(jobId)}${keepDoc ? '?keepDoc=true' : ''}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        deletedDocId?: string;
        deletedCollection?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Could not delete PDF upload job.');
      }

      const matchingServerJob = serverJobs.find((j) => j.id === jobId);
      liveFilesByJobIdRef.current.delete(jobId);
      void deleteQueuedPdfBlob(jobId);
      setUploads((prev) => prev.filter((u) => u.id !== jobId && u.serverJobId !== jobId));

      if (auth.currentUser?.emailVerified && authSession?.isFirebaseAdmin) {
        if (!keepDoc && matchingServerJob) {
          if (matchingServerJob.pdfUrl && isFirebaseStorageUrl(matchingServerJob.pdfUrl)) {
            void deletePdfFromFirebaseStorage(matchingServerJob.pdfUrl);
          } else if (matchingServerJob.storedFileName?.startsWith('pdfs/')) {
            void deletePdfFromFirebaseStorage(matchingServerJob.storedFileName);
          }
        }
        void deletePdfJobFromFirestore(jobId).catch(() => {});
        if (!keepDoc && data.deletedDocId && data.deletedCollection) {
          void adminDeleteCuratedDoc(data.deletedCollection, data.deletedDocId).catch(() => {});
        }
      }

      await Promise.all([refreshServerJobs(), refreshDynamicContent()]);
    },
    [authSession?.isFirebaseAdmin, getFreshToken, refreshDynamicContent, refreshServerJobs, serverJobs]
  );

  const cancelUpload = useCallback(
    (jobId: string) => {
      const controller = controllersRef.current.get(jobId);
      if (controller) {
        controller.abort();
        controllersRef.current.delete(jobId);
      }
      patchJob(jobId, {
        status: 'Paused',
        phase: 'cancelled',
        speedMbps: 0,
        error: 'Upload paused. Uploaded chunks remain saved on server—tap Resume anytime.',
      });
    },
    [patchJob]
  );

  const dismissUpload = useCallback((jobId: string) => {
    setUploads((prev) => prev.filter((item) => item.id !== jobId));
  }, []);

  const clearFinishedUploads = useCallback(() => {
    setUploads((prev) =>
      prev.filter((item) => item.phase === 'uploading' || item.phase === 'finalizing')
    );
  }, []);

  const startTextbookUpload = useCallback(
    (input: TextbookBackgroundUploadInput): string => {
      const localJobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const initialJob: BackgroundUploadJob = {
        id: localJobId,
        fingerprint: computePdfFingerprint(input.file),
        kind: 'textbook',
        title: input.title,
        fileName: input.file.name,
        totalBytes: input.file.size,
        uploadedBytes: 0,
        percent: 0,
        speedMbps: 0,
        status: 'Pending',
        phase: 'uploading',
        targetRoute: '/app/textbooks',
        metadata: {
          requestedType: 'textbook',
          requestedClass: input.classLevel,
          requestedSubject: input.subject,
          requestedTitle: input.title,
          requestedBoard: 'Sindh Textbook Board',
          requestedLanguage: input.language,
          requestedDescription: input.description,
          targetDocId: input.targetBookId,
        },
        createdAt: Date.now(),
      };
      setUploads((prev) => [initialJob, ...prev]);

      void enqueuePersistentPdfUpload(
        localJobId,
        'textbook',
        input.file,
        initialJob.metadata!,
        {
          textbookExtra: {
            titleUr: input.titleUr,
            edition: input.edition,
            chaptersList: input.chaptersList,
            definitions: input.definitions,
            contentStatus: 'published',
          },
        }
      );

      return localJobId;
    },
    [enqueuePersistentPdfUpload]
  );

  const startAdminTextbookUpload = useCallback(
    (input: AdminTextbookBackgroundUploadInput): string => {
      const localJobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      if (input.file) {
        const initialJob: BackgroundUploadJob = {
          id: localJobId,
          fingerprint: computePdfFingerprint(input.file),
          kind: 'admin-textbook',
          title: input.title,
          fileName: input.file.name,
          totalBytes: input.file.size,
          uploadedBytes: 0,
          percent: 0,
          speedMbps: 0,
          status: 'Pending',
          phase: 'uploading',
          targetRoute: '/app/textbooks',
          metadata: {
            requestedType: 'textbook',
            requestedClass: input.classLevel,
            requestedSubject: input.subject,
            requestedTitle: input.title,
            requestedBoard: 'Sindh Textbook Board',
            requestedLanguage: input.language,
            requestedDescription: input.description,
          },
          createdAt: Date.now(),
        };
        setUploads((prev) => [initialJob, ...prev]);

        void enqueuePersistentPdfUpload(
          localJobId,
          'admin-textbook',
          input.file,
          initialJob.metadata!,
          {
            textbookExtra: {
              edition: input.edition,
              officialPortalUrl: input.officialPortalUrl,
              chaptersList: input.chaptersList,
              contentStatus: input.contentStatus,
            },
          }
        );
        return localJobId;
      }

      // Metadata-only syllabus chapter guide (no PDF file)
      const controller = new AbortController();
      controllersRef.current.set(localJobId, controller);
      setUploads((prev) => [
        {
          id: localJobId,
          kind: 'admin-textbook',
          title: input.title,
          fileName: 'Syllabus Guide (Metadata)',
          totalBytes: 1,
          uploadedBytes: 1,
          percent: 95,
          speedMbps: 0,
          status: 'Processing',
          phase: 'finalizing',
          targetRoute: '/app/textbooks',
          createdAt: Date.now(),
        },
        ...prev,
      ]);

      (async () => {
        try {
          const currentUser = auth.currentUser;
          if (!currentUser || !currentUser.emailVerified) {
            throw new Error('Administrator Google account authentication is required.');
          }
          const savedBook = await publishTextbookToFirestore(currentUser.uid, {
            title: input.title,
            titleUr: input.title,
            classLevel: input.classLevel,
            subject: input.subject,
            board: 'Sindh Textbook Board',
            language: input.language,
            edition: input.edition,
            description: input.description,
            ...(input.officialPortalUrl ? { officialPortalUrl: input.officialPortalUrl } : {}),
            chaptersList: input.chaptersList,
            definitions: [],
            exercisesCount: input.chaptersList.length,
            availability: 'chapter-guide',
            contentStatus: input.contentStatus,
          });
          await refreshDynamicContent();
          patchJob(localJobId, {
            status: 'Completed',
            phase: 'completed',
            percent: 100,
            resultId: savedBook.id,
          });
          setLastCompletedUpload({
            jobId: localJobId,
            kind: 'admin-textbook',
            resultId: savedBook.id,
            completedAt: Date.now(),
          });
          pushNotification({
            title: 'Admin Textbook Published',
            message: `"${input.title}" has been published to the library.`,
            category: 'system',
          });
        } catch (err: unknown) {
          patchJob(localJobId, {
            status: 'Failed',
            phase: 'error',
            error: err instanceof Error ? err.message : 'Unable to save textbook guide.',
          });
        } finally {
          controllersRef.current.delete(localJobId);
        }
      })();

      return localJobId;
    },
    [enqueuePersistentPdfUpload, patchJob, pushNotification, refreshDynamicContent]
  );

  const startPaperUpload = useCallback(
    (input: PaperBackgroundUploadInput): string => {
      const localJobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      if (input.file) {
        const initialJob: BackgroundUploadJob = {
          id: localJobId,
          fingerprint: computePdfFingerprint(input.file),
          kind: 'paper',
          title: input.title,
          fileName: input.file.name,
          totalBytes: input.file.size,
          uploadedBytes: 0,
          percent: 0,
          speedMbps: 0,
          status: 'Pending',
          phase: 'uploading',
          targetRoute: '/app/papers',
          metadata: {
            requestedType: 'past-paper',
            requestedClass: input.classLevel,
            requestedSubject: input.subject,
            requestedYear: input.year,
            requestedTitle: input.title,
            requestedBoard: input.board,
            requestedLanguage: input.language,
            requestedDescription: input.description,
            targetDocId: input.targetPaperId,
          },
          createdAt: Date.now(),
        };
        setUploads((prev) => [initialJob, ...prev]);

        void enqueuePersistentPdfUpload(
          localJobId,
          'paper',
          input.file,
          initialJob.metadata!,
          {
            paperExtra: {
              examType: input.examType,
              verificationStatus: input.verificationStatus,
              solutionStatus: input.solutionStatus,
              isRepeated: input.isRepeated,
              contentStatus: 'published',
            },
          }
        );
        return localJobId;
      }

      // External URL past paper link (no PDF upload required)
      const controller = new AbortController();
      controllersRef.current.set(localJobId, controller);
      setUploads((prev) => [
        {
          id: localJobId,
          kind: 'paper',
          title: input.title,
          fileName: input.url || 'Past Paper Link',
          totalBytes: 1,
          uploadedBytes: 1,
          percent: 95,
          speedMbps: 0,
          status: 'Processing',
          phase: 'finalizing',
          targetRoute: '/app/papers',
          createdAt: Date.now(),
        },
        ...prev,
      ]);

      (async () => {
        try {
          const currentUser = auth.currentUser;
          if (!currentUser || !currentUser.emailVerified) {
            throw new Error('Administrator Google account authentication is required.');
          }
          const savedPaper = await publishPaperToFirestore(currentUser.uid, {
            id: input.targetPaperId || undefined,
            title: input.title,
            subject: input.subject,
            classLevel: input.classLevel,
            board: input.board,
            year: input.year,
            examType: input.examType,
            verificationStatus: input.verificationStatus,
            sourceLabel: 'Submitted Archive Link',
            description: input.description,
            url: input.url || undefined,
            isUploaded: false,
            language: input.language,
            solutionStatus: input.solutionStatus,
            isRepeated: input.isRepeated,
            contentStatus: 'published',
            tags: [input.board, `Class ${input.classLevel}`, String(input.year)],
          });
          await refreshDynamicContent();
          patchJob(localJobId, {
            status: 'Completed',
            phase: 'completed',
            percent: 100,
            resultId: savedPaper.id,
          });
          setLastCompletedUpload({
            jobId: localJobId,
            kind: 'paper',
            resultId: savedPaper.id,
            completedAt: Date.now(),
          });
          pushNotification({
            title: 'Past Paper Added',
            message: `"${savedPaper.title}" is now available in your Past Paper Library.`,
            category: 'system',
          });
        } catch (err: unknown) {
          patchJob(localJobId, {
            status: 'Failed',
            phase: 'error',
            error: err instanceof Error ? err.message : 'Unable to save past paper link.',
          });
        } finally {
          controllersRef.current.delete(localJobId);
        }
      })();

      return localJobId;
    },
    [enqueuePersistentPdfUpload, patchJob, pushNotification, refreshDynamicContent]
  );

  return (
    <UploadContext.Provider
      value={{
        uploads,
        lastCompletedUpload,
        serverJobs,
        jobStats,
        loadingServerJobs,
        refreshServerJobs,
        startUnifiedPdfUploads,
        retryServerPdfJob,
        deleteServerPdfJob,
        resumePendingClientUploads,
        startTextbookUpload,
        startAdminTextbookUpload,
        startPaperUpload,
        cancelUpload,
        dismissUpload,
        clearFinishedUploads,
      }}
    >
      {children}
    </UploadContext.Provider>
  );
};

export function useUploads(): UploadContextValue {
  const ctx = useContext(UploadContext);
  if (!ctx) throw new Error('useUploads must be used inside UploadProvider');
  return ctx;
}
