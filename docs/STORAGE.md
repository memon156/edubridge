# Storage Architecture & Persistence Limits

This document explains how EduBridge Pakistan stores data and uploaded PDFs on disk, what happens on ephemeral hosting (such as Cloud Run), and how to migrate to persistent cloud storage.

## Current Disk Layout

| Path | Contents | Write Strategy |
| --- | --- | --- |
| `data/store.json` | Local user accounts, student state, admin-curated questions/notes/chapters/exams, contact messages, settings, and error logs | Atomic (`tmp` file + `rename`) and serialized via an in-process async queue (`enqueueStoreTask` in `server/services/store.ts`) |
| `data/pdf-jobs.json` | Resumable chunked PDF upload job state and retry metadata | Atomic + serialized via `server/services/store.ts` |
| `data/exam-sessions.json` | Active timed/adaptive exam session records | Atomic (`tmp` file + `rename`) in `server/exam/helpers.ts` |
| `uploads/textbooks/` | Uploaded textbook PDFs (up to 500 MB) | Resumable 2 MB chunks merged on disk |
| `uploads/papers/` | Uploaded past paper PDFs | Direct or chunked upload on disk |
| `uploads/notes/` | Uploaded study note PDFs | Chunked upload on disk |
| `uploads/.chunks/` | In-progress chunk buffers awaiting completion | Cleaned on complete/cancel |

You can override the data root via the `DATA_DIR` environment variable (defaults to `./data`).

## Ephemeral Disk Warning (Cloud Run / Containers)

Container platforms such as **Google Cloud Run** mount local directories (`./data`, `./uploads`) on an ephemeral, in-memory filesystem:
- Any writes to `data/store.json` or `uploads/` are **lost** when a container restarts, scales to zero, or deploys a new revision.
- Multiple horizontal instances do **not** share `data/store.json` or local PDFs, so local sessions, newly registered local users, and uploaded files will diverge across instances.

At startup, when `NODE_ENV=production`, the server logs a **non-crashing warning** (`ephemeral_storage_warning`) if `DATA_DIR` is unset, points to `/tmp`, or runs inside Cloud Run without a persistent mount path.

## Firebase Configuration Files

Two JSON files remain at the repository root because both the client SDK, server auth middleware, and Firebase tooling reference them directly:
- **`firebase-applet-config.json`** — Public Firebase Web SDK configuration (`projectId`, `firestoreDatabaseId`, `apiKey`, `authDomain`). Imported by `src/lib/firebase.ts` and read by `server/middleware/auth.ts`.
- **`firebase-blueprint.json`** — Schema documentation for Firestore collections and field validation bounds aligned with `firestore.rules`.

## Migration Path to Persistent Storage

1. **Structured App Data (`data/store.json`):**
   - Student progress, notes, tasks, quiz/exam history, and curated content already have matching Firestore schemas and rules (`firestore.rules` + `firebase-blueprint.json`).
   - Move remaining server-side records (`users`, `customExams`, `exam-sessions`, `pdfUploadJobs`) into Firestore collections or a managed PostgreSQL database (Cloud SQL).
2. **Large PDF Binaries (`uploads/`):**
   - Store uploaded PDFs in **Google Cloud Storage** or **Firebase Storage** (`storage.rules`) with signed URLs or a byte-range proxy.
   - GCS natively supports HTTP `206 Partial Content` byte-range streaming for >150 MB textbooks without consuming container RAM.
3. **Resumable Uploads:**
   - Replace local `uploads/.chunks/` assembly with GCS resumable upload sessions or multipart uploads.
4. **Cutover:**
   - Keep `writeStore`/`readStore` behind the existing `server/services/store.ts` interface so route handlers stay unchanged while swapping the backing adapter.
