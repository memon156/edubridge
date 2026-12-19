import type { Express } from 'express';
import { registerCustomExamRoutes } from './customExamRoutes';
import { createMergedContentLoader, createSessionStore } from './helpers';
import { registerQuestionBankRoutes } from './questionBankRoutes';
import { registerExamSessionRoutes } from './sessionRoutes';
import type { ExamEngineDeps, ExamEngineStoreSlice, ExamSessionRecord } from './types';

export type { ExamEngineDeps, ExamEngineStoreSlice, ExamSessionRecord };

export function registerExamEngineRoutes(app: Express, deps: ExamEngineDeps): void {
  const sessionStore = createSessionStore(deps.dataDir);
  const getMergedContent = createMergedContentLoader(deps);

  registerExamSessionRoutes(app, deps, getMergedContent, sessionStore);
  registerQuestionBankRoutes(app, deps, getMergedContent);
  registerCustomExamRoutes(app, deps, getMergedContent);
}
