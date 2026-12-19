# ADR: Dual Authentication Architecture

**Status:** Accepted  
**Date:** 2026-12-18

## Context

EduBridge Pakistan serves two distinct runtime environments:
1. **Self-hosted / Express API (`server/`)** with local JSON storage (`data/store.json`), used in offline-friendly classrooms, CI tests, and server-side exam/admin operations.
2. **Firebase Client Sync (`firebase/auth` + Cloud Firestore)** for Google Sign-In, cross-device student state sync, and strict document-level RBAC enforced by `firestore.rules`.

## Decision

The backend supports **both** authentication mechanisms on protected endpoints (`requireAuth` and `requireAdmin` in `server/middleware/auth.ts`):

| Dimension | Local Signed Tokens (HMAC-SHA256) | Firebase ID Tokens (RS256 JWT) |
| --- | --- | --- |
| **Format** | `<base64url(payload)>.<hmac_sha256_sig>` | Standard 3-part Google/Firebase JWT |
| **Who uses it** | Local student accounts (email/password) and local root admin (`admin-root`) | Google Sign-In students and Firestore-registered admins |
| **Verification** | Timing-safe HMAC-SHA256 check using `SESSION_SECRET`, expiry (`exp`), and live `tokenVersion` (`tv`) check against `data/store.json` | RS256 verification against Google's public x509 certs (`aud`, `iss`, `exp`, `sub`) |
| **How `admin` is decided** | Token has `role: 'admin'` and `uid: 'admin-root'`, issued only after passing `verifyAdminPasscode()` against `ADMIN_PASSCODE` or stored `scrypt` hash | `email_verified == true` AND document `/admins/{uid}` exists in Firestore (checked using caller's Bearer token, cached 60s) |
| **Revocation** | Bumping `tokenVersion` / `adminTokenVersion` on logout or password change invalidates all old tokens | Standard Firebase short-lived ID token expiry (~1h) |
| **Transport & CSRF** | `Bearer` header or `HttpOnly`, `SameSite=Lax` cookie (`eb_session`, `Secure` in prod); cookie mutations require matching `Origin` or `X-Requested-With: EduBridge` | `Authorization: Bearer <idToken>` header |

## Complete API Route Auth Matrix

| Method | Route | Auth Level | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/health`, `/api/settings`, `/api/content`, `/api/papers` | `public` | Read-only status & published metadata |
| `GET` | `/api/papers/file/:filename`, `/api/textbooks/file/:filename`, `/api/notes/file/:filename` | `public` | Byte-range PDF streaming |
| `POST` | `/api/contact` | `public` | Rate-limited contact submission |
| `POST` | `/api/ai/tutor`, `/api/ai/evaluate-written`, `/api/ai/summarize-note`, `/api/ai/generate-questions`, `/api/ai/revision-plan` | `public` | Rate-limited (`rateLimitAi`); verified users get dedicated buckets |
| `GET` | `/api/exams/scheduled` | `public` | Published exams only |
| `POST` | `/api/exams/start`, `/api/exams/adaptive-next`, `/api/exams/submit` | `public` | Guarded by opaque server-issued `examSessionToken` |
| `POST` | `/api/auth/register`, `/api/auth/login`, `/api/auth/recover-password`, `/api/auth/admin-login`, `/api/auth/admin-bootstrap` | `public` | Rate-limited (`rateLimitAuth`) + account lockout; prod bootstrap requires `ADMIN_SETUP_TOKEN` |
| `GET` | `/api/auth/me`, `/api/auth/admin-status` | `public` | Returns current session state or setup status without leaking secrets |
| `POST` | `/api/auth/logout` | `public` | Clears cookie & bumps `tokenVersion` if authenticated |
| `POST` | `/api/auth/change-password`, `/api/auth/recovery-pin` | `student` | `requireAuth` (+ rate limit) |
| `GET` | `/api/student/state`, `/api/student/conversations` | `student` | `requireAuth` |
| `PUT` | `/api/student/state` | `student` | `requireAuth` |
| `POST` | `/api/student/conversations` | `student` | `requireAuth` |
| `DELETE` | `/api/student/conversations/:id` | `student` | `requireAuth` |
| `GET` | `/api/auth/admin-session` | `admin` | `requireAdmin` |
| `GET` | `/api/admin/overview`, `/api/admin/metrics`, `/api/admin/questions`, `/api/admin/exams`, `/api/admin/exams/:id/preview` | `admin` | `requireAdmin` |
| `POST`/`PATCH`/`DELETE` | `/api/admin/questions`, `/api/admin/questions/:kind/:id`, `/api/admin/questions/bulk`, `/api/admin/questions/import-pdf` | `admin` | `requireAdmin` (`import-pdf` also uses `rateLimitAi`) |
| `POST`/`PATCH`/`DELETE` | `/api/admin/exams`, `/api/admin/exams/:id` | `admin` | `requireAdmin` |
| `POST`/`PATCH`/`PUT`/`DELETE` | `/api/admin/papers/:id/*`, `/api/admin/subjects*`, `/api/admin/chapters*`, `/api/admin/textbooks*`, `/api/admin/uploaded-notes/:id`, `/api/admin/notes*`, `/api/admin/short-long*`, `/api/admin/mcqs*`, `/api/admin/diagrams*`, `/api/admin/system-errors`, `/api/admin/daily-challenge`, `/api/admin/gamification`, `/api/admin/chapter-resources*`, `/api/admin/diagram-notes*`, `/api/admin/settings` | `admin` | `requireAdmin` |
| `POST` | `/api/papers/upload`, `/api/textbooks`, `/api/textbooks/upload-file` | `admin` | `requireAdmin` + `rateLimitUpload` |
| `POST`/`DELETE` | `/api/uploads/{init,chunk,complete,cancel/:uploadId}`, `/api/textbooks/{upload-init,upload-chunk,upload-complete,upload-cancel/:uploadId}` | `admin` | `requireAdmin` (`init`/`chunk` also rate-limited) |
| `GET`/`POST`/`DELETE` | `/api/pdf-jobs`, `/api/pdf-jobs/:id`, `/api/pdf-jobs/init`, `/api/pdf-jobs/:id/{chunk,finalize,retry}` | `admin` | `requireAdmin` (`init`/`chunk` also rate-limited) |

## Consequences

- **Pros:** Zero external auth dependency for local/offline grading and CI; seamless Google Sign-In + Firestore RBAC in hosted mode.
- **Cons:** Two token formats and two admin definitions must stay documented and tested whenever endpoints are added.
