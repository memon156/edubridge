import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useEdu } from './EduContext';
import { auth } from '../lib/firebase';
import { publishPaperToFirestore, publishTextbookToFirestore } from '../lib/firestoreStore';
import type {
  BoardName,
  ClassLevel,
  ContentStatus,
  MediumLanguage,
  PaperExamType,
  PaperVerificationStatus,
  SubjectId,
} from '../types/edu';
import { formatFileSizeMb, uploadChunkedPdfFile } from '../utils/uploadTextbookPdf';

export type BackgroundUploadKind = 'textbook' | 'admin-textbook' | 'paper';
export type BackgroundUploadPhase = 'uploading' | 'finalizing' | 'completed' | 'error' | 'cancelled';

export interface BackgroundUploadJob {
  id: string;
  kind: BackgroundUploadKind;
  title: string;
  fileName: string;
  totalBytes: number;
  uploadedBytes: number;
  percent: number;
  speedMbps: number;
  phase: BackgroundUploadPhase;
  error?: string;
  targetRoute: string;
  resultId?: string;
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

interface UploadContextValue {
  uploads: BackgroundUploadJob[];
  lastCompletedUpload: LastCompletedUploadEvent | null;
  startTextbookUpload: (input: TextbookBackgroundUploadInput) => string;
  startAdminTextbookUpload: (input: AdminTextbookBackgroundUploadInput) => string;
  startPaperUpload: (input: PaperBackgroundUploadInput) => string;
  cancelUpload: (jobId: string) => void;
  dismissUpload: (jobId: string) => void;
  clearFinishedUploads: () => void;
}

const UploadContext = createContext<UploadContextValue | null>(null);

export const UploadProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { authSession, refreshDynamicContent, pushNotification } = useEdu();
  const [uploads, setUploads] = useState<BackgroundUploadJob[]>([]);
  const [lastCompletedUpload, setLastCompletedUpload] = useState<LastCompletedUploadEvent | null>(null);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());

  const hasActiveUploads = uploads.some((u) => u.phase === 'uploading' || u.phase === 'finalizing');

  useEffect(() => {
    if (!hasActiveUploads) return;
    const handleBeforeUnload = (ev: BeforeUnloadEvent) => {
      ev.preventDefault();
      ev.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasActiveUploads]);

  const patchJob = useCallback((jobId: string, patch: Partial<BackgroundUploadJob>) => {
    setUploads((prev) => prev.map((item) => (item.id === jobId ? { ...item, ...patch } : item)));
  }, []);

  const cancelUpload = useCallback(
    (jobId: string) => {
      const controller = controllersRef.current.get(jobId);
      if (controller) {
        controller.abort();
        controllersRef.current.delete(jobId);
      }
      patchJob(jobId, { phase: 'cancelled', error: 'Upload cancelled. No partial file was saved.' });
    },
    [patchJob]
  );

  const dismissUpload = useCallback((jobId: string) => {
    setUploads((prev) => prev.filter((item) => item.id !== jobId));
  }, []);

  const clearFinishedUploads = useCallback(() => {
    setUploads((prev) => prev.filter((item) => item.phase === 'uploading' || item.phase === 'finalizing'));
  }, []);

  const startTextbookUpload = useCallback(
    (input: TextbookBackgroundUploadInput): string => {
      const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const controller = new AbortController();
      controllersRef.current.set(jobId, controller);

      const initialJob: BackgroundUploadJob = {
        id: jobId,
        kind: 'textbook',
        title: input.title,
        fileName: input.file.name,
        totalBytes: input.file.size,
        uploadedBytes: 0,
        percent: 0,
        speedMbps: 0,
        phase: 'uploading',
        targetRoute: '/app/textbooks',
        createdAt: Date.now(),
      };
      setUploads((prev) => [initialJob, ...prev]);

      (async () => {
        try {
          const token = input.token ?? authSession?.token;
          const uploaded = await uploadChunkedPdfFile(input.file, {
            target: 'textbook',
            token,
            signal: controller.signal,
            onProgress: (info) => {
              patchJob(jobId, {
                uploadedBytes: info.uploadedBytes,
                totalBytes: info.totalBytes,
                percent: info.percent,
                speedMbps: info.speedMbps,
                phase: info.phase,
              });
            },
          });

          patchJob(jobId, { phase: 'finalizing', percent: 100 });
          const currentUser = auth.currentUser;
          if (!currentUser || !currentUser.emailVerified) {
            throw new Error('Please sign in with Google first to publish an uploaded PDF book.');
          }

          const pdfUrl = `/api/textbooks/file/${encodeURIComponent(uploaded.storedFileName)}`;
          const savedBook = await publishTextbookToFirestore(currentUser.uid, {
            id: input.targetBookId || undefined,
            title: input.title,
            titleUr: input.titleUr || input.title,
            classLevel: input.classLevel,
            subject: input.subject,
            board: 'Sindh Textbook Board',
            language: input.language,
            edition: input.edition || 'Uploaded PDF Book',
            description: input.description,
            pdfUrl,
            fileName: input.file.name,
            fileSizeBytes: uploaded.fileSizeBytes,
            chaptersList: input.chaptersList,
            definitions: input.definitions || [],
            exercisesCount: input.chaptersList.length,
            availability: 'uploaded-pdf',
            contentStatus: 'published',
          });

          await refreshDynamicContent();
          patchJob(jobId, {
            phase: 'completed',
            percent: 100,
            uploadedBytes: uploaded.fileSizeBytes,
            resultId: savedBook.id,
          });
          setLastCompletedUpload({
            jobId,
            kind: 'textbook',
            resultId: savedBook.id,
            completedAt: Date.now(),
          });
          pushNotification({
            title: 'PDF Book Added',
            message: `"${savedBook.title}" (${formatFileSizeMb(uploaded.fileSizeBytes)}) is ready in Book Library.`,
            category: 'system',
          });
        } catch (err: unknown) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            patchJob(jobId, { phase: 'cancelled', error: 'Upload cancelled. No partial file was saved.' });
          } else {
            patchJob(jobId, {
              phase: 'error',
              error: err instanceof Error ? err.message : 'Unable to upload PDF book right now.',
            });
          }
        } finally {
          controllersRef.current.delete(jobId);
        }
      })();

      return jobId;
    },
    [authSession?.token, patchJob, pushNotification, refreshDynamicContent]
  );

  const startAdminTextbookUpload = useCallback(
    (input: AdminTextbookBackgroundUploadInput): string => {
      const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const controller = new AbortController();
      controllersRef.current.set(jobId, controller);

      const initialJob: BackgroundUploadJob = {
        id: jobId,
        kind: 'admin-textbook',
        title: input.title,
        fileName: input.file?.name || 'Metadata Only',
        totalBytes: input.file?.size || 1,
        uploadedBytes: 0,
        percent: input.file ? 0 : 95,
        speedMbps: 0,
        phase: input.file ? 'uploading' : 'finalizing',
        targetRoute: '/app/textbooks',
        createdAt: Date.now(),
      };
      setUploads((prev) => [initialJob, ...prev]);

      (async () => {
        try {
          let storedFileName: string | undefined;
          let uploadedSize = 0;

          if (input.file) {
            const uploaded = await uploadChunkedPdfFile(input.file, {
              target: 'textbook',
              token: input.adminToken,
              signal: controller.signal,
              onProgress: (info) => {
                patchJob(jobId, {
                  uploadedBytes: info.uploadedBytes,
                  totalBytes: info.totalBytes,
                  percent: info.percent,
                  speedMbps: info.speedMbps,
                  phase: info.phase,
                });
              },
            });
            storedFileName = uploaded.storedFileName;
            uploadedSize = uploaded.fileSizeBytes;
          }

          patchJob(jobId, { phase: 'finalizing', percent: 100 });
          const currentUser = auth.currentUser;
          if (!currentUser || !currentUser.emailVerified) {
            throw new Error('Administrator Google account authentication is required.');
          }
          const pdfUrl = storedFileName ? `/api/textbooks/file/${encodeURIComponent(storedFileName)}` : undefined;
          const savedBook = await publishTextbookToFirestore(currentUser.uid, {
            title: input.title,
            titleUr: input.title,
            classLevel: input.classLevel,
            subject: input.subject,
            board: 'Sindh Textbook Board',
            language: input.language,
            edition: input.edition,
            description: input.description,
            pdfUrl,
            fileName: input.file?.name,
            fileSizeBytes: uploadedSize || undefined,
            chaptersList: input.chaptersList,
            definitions: [],
            exercisesCount: input.chaptersList.length,
            availability: pdfUrl ? 'uploaded-pdf' : 'chapter-guide',
            contentStatus: input.contentStatus,
          });

          await refreshDynamicContent();
          patchJob(jobId, {
            phase: 'completed',
            percent: 100,
            uploadedBytes: uploadedSize || initialJob.totalBytes,
            resultId: savedBook.id,
          });
          setLastCompletedUpload({
            jobId,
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
          if (err instanceof DOMException && err.name === 'AbortError') {
            patchJob(jobId, { phase: 'cancelled', error: 'Upload cancelled. No partial file was saved.' });
          } else {
            patchJob(jobId, {
              phase: 'error',
              error: err instanceof Error ? err.message : 'Unable to upload textbook.',
            });
          }
        } finally {
          controllersRef.current.delete(jobId);
        }
      })();

      return jobId;
    },
    [patchJob, pushNotification, refreshDynamicContent]
  );

  const startPaperUpload = useCallback(
    (input: PaperBackgroundUploadInput): string => {
      const jobId = `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const controller = new AbortController();
      controllersRef.current.set(jobId, controller);

      const initialJob: BackgroundUploadJob = {
        id: jobId,
        kind: 'paper',
        title: input.title,
        fileName: input.file?.name || input.url || 'Past Paper Resource',
        totalBytes: input.file?.size || 1,
        uploadedBytes: 0,
        percent: input.file ? 0 : 95,
        speedMbps: 0,
        phase: input.file ? 'uploading' : 'finalizing',
        targetRoute: '/app/papers',
        createdAt: Date.now(),
      };
      setUploads((prev) => [initialJob, ...prev]);

      (async () => {
        try {
          const token = input.token ?? authSession?.token;
          let storedFileName: string | undefined;
          let uploadedSize = 0;

          if (input.file) {
            const uploaded = await uploadChunkedPdfFile(input.file, {
              target: 'paper',
              token,
              signal: controller.signal,
              onProgress: (info) => {
                patchJob(jobId, {
                  uploadedBytes: info.uploadedBytes,
                  totalBytes: info.totalBytes,
                  percent: info.percent,
                  speedMbps: info.speedMbps,
                  phase: info.phase,
                });
              },
            });
            storedFileName = uploaded.storedFileName;
            uploadedSize = uploaded.fileSizeBytes;
          }

          patchJob(jobId, { phase: 'finalizing', percent: 100 });
          const currentUser = auth.currentUser;
          if (!currentUser || !currentUser.emailVerified) {
            throw new Error('Please sign in with Google first to publish a past paper.');
          }
          const pdfUrl = storedFileName
            ? `/api/papers/file/${encodeURIComponent(storedFileName)}`
            : input.url || undefined;
          const savedPaper = await publishPaperToFirestore(currentUser.uid, {
            id: input.targetPaperId || undefined,
            title: input.title,
            subject: input.subject,
            classLevel: input.classLevel,
            board: input.board,
            year: input.year,
            examType: input.examType,
            verificationStatus: input.verificationStatus,
            sourceLabel: storedFileName ? 'Student Uploaded PDF' : 'Submitted Archive Link',
            description: input.description,
            url: pdfUrl,
            fileName: input.file?.name,
            fileSizeBytes: uploadedSize || undefined,
            isUploaded: Boolean(storedFileName),
            language: input.language,
            solutionStatus: input.solutionStatus,
            isRepeated: input.isRepeated,
            contentStatus: 'published',
            tags: [input.board, `Class ${input.classLevel}`, String(input.year)],
          });

          await refreshDynamicContent();
          patchJob(jobId, {
            phase: 'completed',
            percent: 100,
            uploadedBytes: uploadedSize || initialJob.totalBytes,
            resultId: savedPaper.id,
          });
          setLastCompletedUpload({
            jobId,
            kind: 'paper',
            resultId: savedPaper.id,
            completedAt: Date.now(),
          });
          pushNotification({
            title: 'Past Paper Added',
            message: uploadedSize
              ? `"${savedPaper.title}" (${formatFileSizeMb(uploadedSize)}) is now ready in Past Papers.`
              : `"${savedPaper.title}" is now available in your Past Paper Library.`,
            category: 'system',
          });
        } catch (err: unknown) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            patchJob(jobId, { phase: 'cancelled', error: 'Upload cancelled. No partial file was saved.' });
          } else {
            patchJob(jobId, {
              phase: 'error',
              error: err instanceof Error ? err.message : 'Unable to upload past paper right now.',
            });
          }
        } finally {
          controllersRef.current.delete(jobId);
        }
      })();

      return jobId;
    },
    [authSession?.token, patchJob, pushNotification, refreshDynamicContent]
  );

  return (
    <UploadContext.Provider
      value={{
        uploads,
        lastCompletedUpload,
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
