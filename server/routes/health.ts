import { Router } from 'express';
import { getGeminiClient } from '../services/gemini';
import { readStore } from '../services/store';

export const healthRouter = Router();

healthRouter.get('/api/health', (_req, res) => {
  const aiReady = Boolean(getGeminiClient());
  res.json({
    status: 'ok',
    aiConfigured: aiReady,
    storageMode: 'express-json-offline-sync',
  });
});

healthRouter.get('/api/settings', (_req, res) => {
  const store = readStore();
  res.json({
    settings: {
      platformAnnouncement: store.adminSettings.platformAnnouncement,
      allowStudentUploads: store.adminSettings.allowStudentUploads,
      maxAiRequestsPerMinute: store.adminSettings.maxAiRequestsPerMinute,
      maintenanceNotice: store.adminSettings.maintenanceNotice,
      updatedAt: store.adminSettings.updatedAt,
    },
  });
});
