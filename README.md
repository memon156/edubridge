# EduBridge Pakistan 3.0

Offline-capable Sindh Board Class 9 & 10 exam simulator, textbook library, formula studio, and Gemini AI Tutor.

<!-- TODO: Fill in your live deployment URL below after deploying -->
**Live demo:** *(TODO: add your deployed URL after deploying)*

## Why EduBridge

Sindh Board Matric students (BISE Hyderabad and BSEK Karachi) often struggle with fragmented PDFs, inconsistent past paper solutions, and unreliable classroom internet. EduBridge brings a Sindh Board textbook catalog, interactive Section A/B/C practice exams (with estimated weightages marked as non-official), bilingual (English/Urdu) study notes, live formula calculators, and an AI tutor into one fast, offline-friendly workspace built specifically for Class 9 and Class 10 preparation.

## Screenshots

No screenshots are committed yet. To add previews before a demo:

1. Start the app locally (`npm run dev`).
2. Open the app in a desktop or 360px mobile browser view and capture PNGs for:
   - `docs/screenshots/home.png` (Home page)
   - `docs/screenshots/exam.png` (Practice Centre / Board Exam Hall)
   - `docs/screenshots/ai-tutor.png` (AI Study Assistant)
   - `docs/screenshots/admin.png` (Admin Console)
3. Once those files exist, you can embed them here with standard Markdown image links.

---

## Key Capabilities

- **Sindh Board Examination System**: Full-length Section A (MCQs), Section B (Short Questions with internal choice), and Section C (Detailed/Long Questions) simulations across Sciences, Mathematics, Computer Science, English, Urdu, Sindhi, Islamiat, and Pakistan Studies, with BISE grading (`A-1` through `F`) and chapter analytics.
- **Gemini AI Study Assistant**: Streaming and unary responses in English, Urdu script, Sindhi script, and Roman Urdu, grounded in syllabus chapters and uploaded study notes, with automatic retries, secondary model fallback, and offline syllabus lookup when offline.
- **Textbooks, Past Papers & Study Notes**: Resumable chunked PDF uploads (up to 500 MB), HTTP byte-range streaming (`PDF.js`), keyword extraction, and full-text chapter search.
- **Interactive Formulas & Diagram Studio**: 13 real-time Matric science & math formula calculators with worked examples and annotated curriculum diagrams.
- **Student Progress & Admin Console**: XP/achievement tracking, study planner, student sync, and curriculum moderation backed by Express JSON storage (`data/`) and Firebase Firestore (`firestore.rules`).

---

## Architecture

```
.
├── server/                     # Modular Express backend (compiled to dist-server/ via esbuild)
│   ├── config/env.ts           # Env vars, DATA_DIR warning, fail-fast production SESSION_SECRET guard
│   ├── exam/                   # Modular exam engine (types, helpers, session, question bank, custom exams)
│   ├── middleware/             # Helmet (CSP/X-Frame-Options in prod), CORS, async scrypt auth, rate limits
│   ├── routes/                 # Modular routers (health, auth, student, papers, textbooks, pdfJobs, admin, ai)
│   ├── services/               # Atomic serialized store, disk/chunk storage, PDF worker, Gemini retries/fallback
│   ├── utils/                  # Structured secret-redacting logger & input/PDF validators
│   └── index.ts                # Express + Vite/dist entry point
├── src/                        # React 19 + TypeScript + Tailwind v4 frontend
│   ├── components/             # Exam hall, calculators, PDF reader, admin panels, layout
│   ├── context/                # EduContext & chunked UploadContext
│   ├── data/                   # STBB syllabus, blueprints, formulas, diagrams, offline lookup
│   ├── lib/                    # Firebase SDK client & Firestore sync helpers
│   ├── pages/                  # Learning modules, AI Tutor, Admin Console
│   └── utils/                  # Pure XP/achievement helpers & PDF utilities
├── docs/                       # Architecture, auth ADR, storage, exhibition, and security docs
├── firestore.rules             # Default-deny, owner-isolated, schema-validated Firestore rules
├── firebase-applet-config.json # Public Firebase Web SDK config (imported by src/lib/firebase.ts & server/middleware/auth.ts)
└── firebase-blueprint.json     # Firestore collection schema reference aligned with firestore.rules
```

---

## Getting Started

### Prerequisites
- **Node.js 22+** and **npm**

### Local Development
```bash
npm ci
cp .env.example .env
# Add GEMINI_API_KEY in .env if testing live AI Tutor routes
npm run dev
```
The Express + Vite app starts on `http://localhost:3000`. On first run, `data/store.json` and `data/pdf-jobs.json` are initialized automatically with empty defaults.

### Production Build & Run
```bash
export NODE_ENV=production
export SESSION_SECRET="replace-with-a-random-secret-of-at-least-32-characters"
# Configure either a permanent ADMIN_PASSCODE or a one-time ADMIN_SETUP_TOKEN for first-time bootstrap:
export ADMIN_PASSCODE="replace-with-a-strong-admin-passcode"
# Or, to bootstrap once via POST /api/auth/admin-bootstrap with { passcode, setupToken }:
# export ADMIN_SETUP_TOKEN="replace-with-a-one-time-setup-token"
npm run build
npm start
```
- `npm run build` builds the Vite client into `dist/` and bundles `server/index.ts` via `esbuild` into `dist-server/index.js`.
- `npm start` executes `node dist-server/index.js` without runtime `tsx`.
- In production (`NODE_ENV=production`), `SESSION_SECRET` (>= 32 chars) is mandatory at startup (outside managed Cloud Run fallback), and `/api/auth/admin-bootstrap` returns `403` unless a matching one-time `ADMIN_SETUP_TOKEN` is supplied (while `ADMIN_PASSCODE` is unset).

### Verification Scripts
| Script | Purpose |
| --- | --- |
| `npm run typecheck` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint across `src/`, `server/`, and `firestore.rules` |
| `npm test` | Run Vitest unit & component tests |
| `npm run build` | Build production client (`dist/`) and server (`dist-server/`) |

---

## Known Limitations & Roadmap

- **Ephemeral container storage:** Local `data/store.json` and `uploads/` reset when a stateless container (such as Cloud Run) restarts or scales out. See [Storage Architecture](docs/STORAGE.md) for migration plans.
- **Dual auth model:** Local signed tokens and Firebase ID tokens coexist; keep both covered by tests as routes evolve. See [Auth ADR](docs/ADR-auth.md).
- **Scanned PDF extraction:** Image-only PDFs without selectable text currently return a 422 notice instead of running OCR.
- **Roadmap:** Move server store/uploads to Firestore + Cloud Storage, add OCR support for scanned past papers, expand chapter coverage across all 10 Sindh Board subjects, and capture automated Playwright screenshots in CI.

---

### Admin Access (Starter-Tier Email Allow-List & Custom Claims)

Both `firestore.rules` and `storage.rules` allow admin writes when the user is signed in with a **verified email** AND either:
1. has the `admin: true` Firebase custom claim (if you use a user-owned Firebase project), **or**
2. has their email listed in the `adminEmails()` allow-list.

No real email address is ever committed to this repository.

#### Step 1: Set `ADMIN_EMAILS` for the Express server
In your local `.env` or your hosting platform's environment variables / Secrets settings (never committed to Git):

```env
ADMIN_EMAILS=you@example.com
```

You can list multiple emails separated by commas (`admin1@example.com,admin2@example.com`). The placeholder `REPLACE_WITH_ADMIN_EMAIL@example.com` is ignored automatically.

#### Step 2: Paste the rules into the Firebase Console
1. Open the [Firebase Console](https://console.firebase.google.com/) and select your project.
2. Go to **Firestore Database → Rules**, copy the contents of `firestore.rules`, replace `'replace_with_admin_email@example.com'` inside `adminEmails()` with your real lowercase Google email, and click **Publish**.
3. If you enable Firebase Storage later, repeat the same step in **Storage → Rules** using `storage.rules`.
4. Never commit your real email address back into `firestore.rules` or `storage.rules`.

#### Optional (User-owned Firebase projects only): Custom Claims
On a user-owned Firebase project (not Google-hosted Starter Tier), you can grant `admin: true` via Application Default Credentials (`roles/firebaseauth.admin`):

```bash
gcloud auth application-default login
npx tsx scripts/set-admin-claim.ts admin@example.com
```

After running the script, sign out and sign back in so your browser refreshes its ID token.

### Bulk Content Import Format (Admin Console)

Open **Admin Console → Bulk Import & Coverage** to download blank JSON or CSV templates (no syllabus content is invented or pre-filled) and validate rows before saving to Firestore:

- **Supported types & collections**: `chapters` (`customChapters`), `mcqs` (`adminMcqs`), `questions` (`shortLongQuestions`), `languagePrompts` (`languagePrompts`).
- **Required fields on every row**:
  - `classLevel`: `"9"` or `"10"`
  - `subject`: lowercase subject ID (e.g., `biology`, `physics`, `english`)
  - `chapterId`: chapter identifier
  - `language`: `"English"`, `"Urdu"`, or `"Sindhi"`
  - `sourceReference`: real textbook page or past-paper year (required key; rows with blank `sourceReference` are **rejected** if `contentStatus` is `"verified"`)
  - `contentStatus`: `"draft"`, `"under-review"`, `"verified"`, or `"published"`
- **CSV note**: For `mcqs`, separate the 4 `options` with `|` (e.g., `A|B|C|D`).

---

## Security & Documentation
- [Dual Authentication ADR](docs/ADR-auth.md)
- [Storage Architecture & Limits](docs/STORAGE.md)
- [Firestore Security Specification](docs/security_spec.md)
- [Exhibition Presentation Guide](docs/EXHIBITION_GUIDE.md)
- [Pre-Upgrade Manifest](docs/pre-upgrade-manifest.json)
- [Contributing Guide](CONTRIBUTING.md)
- [License (MIT)](LICENSE)
