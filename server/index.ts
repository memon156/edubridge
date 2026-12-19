import express from 'express';
import fs from 'fs';
import path from 'path';
import { registerExamEngineRoutes, type ExamEngineStoreSlice } from './examEngine';
import {
  DATA_DIR,
  ensureRuntimeDirectories,
  IS_PRODUCTION,
  isPotentiallyEphemeralDataDir,
  PORT,
} from './config/env';
import { requireAdmin } from './middleware/auth';
import { centralizedErrorHandler } from './middleware/errorHandler';
import { rateLimitAi } from './middleware/rateLimit';
import { adaptiveJsonParser, createCorsMiddleware, createHelmetMiddleware } from './middleware/security';
import { adminRouter } from './routes/admin';
import { aiRouter } from './routes/ai';
import { authRouter } from './routes/auth';
import { contactRouter } from './routes/contact';
import { contentRouter } from './routes/content';
import { healthRouter } from './routes/health';
import { papersRouter } from './routes/papers';
import { pdfJobsRouter } from './routes/pdfJobs';
import { studentRouter } from './routes/student';
import { textbooksRouter } from './routes/textbooks';
import { getGeminiClient } from './services/gemini';
import { enqueuePdfJob, extractReadablePdfText, resumeInterruptedPdfJobs } from './services/pdfWorker';
import { resolveStoredPdfPath } from './services/storage';
import {
  initStore,
  isPublicStatus,
  logSystemError,
  normalizeStatus,
  readPdfJobs,
  readStore,
  type StoredMcqRecord,
  type StoredPaperRecord,
  type StoredUploadedNoteRecord,
  upsertPdfJob,
  writeStore,
} from './services/store';
import { logger, requestLoggerMiddleware } from './utils/logger';

export async function createApp() {
  ensureRuntimeDirectories();
  initStore();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(createHelmetMiddleware());
  app.use(createCorsMiddleware());
  app.use(adaptiveJsonParser);
  app.use(requestLoggerMiddleware);

  app.use(healthRouter);

  registerExamEngineRoutes(app, {
    dataDir: DATA_DIR,
    readStore: () => readStore() as unknown as ExamEngineStoreSlice,
    writeStore: (nextSlice) => {
      const current = readStore();
      writeStore({
        ...current,
        subjects: nextSlice.subjects,
        chapters: nextSlice.chapters,
        textbooks: nextSlice.textbooks,
        uploadedNotes: nextSlice.uploadedNotes as StoredUploadedNoteRecord[],
        customPapers: nextSlice.customPapers as StoredPaperRecord[],
        adminMcqs: nextSlice.adminMcqs as unknown as StoredMcqRecord[],
        shortLongQuestions: nextSlice.shortLongQuestions,
        customExams: nextSlice.customExams,
      });
    },
    requireAdmin,
    rateLimitAi,
    getGeminiClient,
    resolveStoredPdfPath: (storedFileName: string) => {
      const located = resolveStoredPdfPath(storedFileName);
      return located ? { filePath: located.filePath } : null;
    },
    extractReadablePdfText,
    normalizeStatus,
    isPublicStatus,
    logSystemError,
  });

  app.use(authRouter);
  app.use(studentRouter);
  app.use(papersRouter);
  app.use(textbooksRouter);
  app.use(pdfJobsRouter);
  app.use(contentRouter);
  app.use(adminRouter);
  app.use(contactRouter);
  app.use(aiRouter);

  // Serve PDF.js legacy worker, CMaps, Standard Fonts, ICC profiles, and WASM decoders cleanly
  const pdfjsRoot = path.resolve(process.cwd(), 'node_modules', 'pdfjs-dist');
  app.get('/pdfjs/pdf.worker.min.mjs', (_req, res) => {
    const workerPath = path.join(pdfjsRoot, 'legacy', 'build', 'pdf.worker.min.mjs');
    if (!fs.existsSync(workerPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.sendFile(workerPath);
  });

  for (const folder of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
    const folderPath = path.join(pdfjsRoot, folder);
    if (fs.existsSync(folderPath)) {
      app.use(
        `/pdfjs/${folder}`,
        express.static(folderPath, {
          maxAge: '7d',
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('.wasm')) {
              res.setHeader('Content-Type', 'application/wasm');
            } else if (filePath.endsWith('.mjs') || filePath.endsWith('.js')) {
              res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
            }
          },
        })
      );
    }
  }
  app.use('/pdfjs', (_req, res) => {
    res.status(404).end();
  });

  // Vite dev middleware or production static build
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use(centralizedErrorHandler);

  return app;
}

async function startServer() {
  const app = await createApp();

  const server = app.listen(PORT, '0.0.0.0', () => {
    logger.info('server_started', {
      port: PORT,
      environment: IS_PRODUCTION ? 'production' : 'development',
    });
    const storageCheck = isPotentiallyEphemeralDataDir();
    if (storageCheck.warn) {
      logger.warn('ephemeral_storage_warning', {
        dataDir: DATA_DIR,
        message: storageCheck.reason,
        docs: 'docs/STORAGE.md',
      });
    }
    resumeInterruptedPdfJobs();
    setInterval(() => {
      const now = Date.now();
      const jobs = readPdfJobs();
      for (const job of jobs) {
        if (
          job.status === 'Failed' &&
          job.storedFileName &&
          job.nextRetryAt &&
          Date.parse(job.nextRetryAt) <= now
        ) {
          upsertPdfJob({
            ...job,
            status: 'Uploaded',
            nextRetryAt: null,
            updatedAt: new Date().toISOString(),
          });
          enqueuePdfJob(job.id);
        }
      }
    }, 10_000).unref();
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    logger.error('server_listen_error', {
      port: PORT,
      code: err.code,
      message: err.message,
    });
    process.exit(1);
  });
}

startServer().catch((err) => {
  logger.error('server_start_failed', {
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
