import type { NextFunction, Request, Response } from 'express';
import { IS_PRODUCTION } from '../config/env';
import { logSystemError } from '../services/store';
import { logger } from '../utils/logger';

interface HttpLikeError {
  status?: number;
  statusCode?: number;
  type?: string;
  code?: string;
  message?: string;
}

export function centralizedErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  const errObj = (typeof err === 'object' && err !== null ? err : {}) as HttpLikeError;
  const errType = errObj.type;
  const errCode = errObj.code;

  if (errType === 'entity.too.large') {
    const isUploadPath =
      req.path === '/api/textbooks/upload-file' ||
      req.path === '/api/textbooks/upload-chunk' ||
      req.path === '/api/uploads/chunk' ||
      req.path.endsWith('/chunk');
    res.status(413).json({
      error: isUploadPath ? 'Upload payload exceeded limit.' : 'Request JSON body exceeded maximum allowed size.',
    });
    return;
  }

  if (errType === 'entity.parse.failed' || err instanceof SyntaxError) {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }

  if (errCode === 'CORS_NOT_ALLOWED') {
    res.status(403).json({ error: 'Origin is not permitted to access this API.' });
    return;
  }

  const status = Number(errObj.status || errObj.statusCode || 500);
  const safeStatus = status >= 400 && status < 600 ? status : 500;
  const rawMessage = err instanceof Error ? err.message : String(errObj.message || 'Internal server error');

  logger.error('unhandled_route_error', {
    method: req.method,
    path: req.path,
    statusCode: safeStatus,
    message: rawMessage,
  });
  logSystemError(req.path || '/api', rawMessage, safeStatus >= 500 ? 'error' : 'warn');

  res.status(safeStatus).json({
    error:
      safeStatus >= 500 && IS_PRODUCTION
        ? 'An unexpected server error occurred. Please try again.'
        : rawMessage || 'Request failed.',
  });
}
