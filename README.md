# EduBridge Pakistan 3.0

**EduBridge Pakistan** is an offline-capable, Sindh Board (BISE Hyderabad & BSEK Karachi) Class 9 and Class 10 Matric study, examination, textbook archive, and Gemini AI Tutor platform.

---

## Key Capabilities

- **Sindh Board Examination System**: Full-length Section A (MCQs), Section B (Short Questions with internal choice), and Section C (Detailed/Long Questions) simulations across Sciences, Mathematics, Computer Science, English, Urdu, Sindhi, Islamiat, and Pakistan Studies, with BISE grading (`A-1` through `F`) and chapter analytics.
- **Gemini AI Study Assistant**: Streaming and unary responses in English, Urdu script, Sindhi script, and Roman Urdu, grounded in syllabus chapters and uploaded study notes, with automatic retries, secondary model fallback, and offline syllabus lookup when offline.
- **Textbooks, Past Papers & Study Notes**: Resumable chunked PDF uploads, byte-range streaming (`PDF.js`), keyword extraction, and full-text chapter search.
- **Interactive Formulas & Diagram Studio**: 13 real-time Matric science & math formula calculators with worked examples and annotated curriculum diagrams.
- **Student Progress & Admin Console**: XP/achievement tracking, study planner, student sync, and curriculum moderation backed by Express JSON storage (`data/`) and Firebase Firestore (`firestore.rules`).

---

## Architecture

```
.
├── server/                     # Modular Express backend (compiled to dist-server/ via esbuild)
│   ├── config/env.ts           # Env vars, runtime dirs, fail-fast production SESSION_SECRET guard
│   ├── middleware/             # Helmet (CSP/X-Frame-Options in prod), CORS, async scrypt auth, rate limits
│   ├── routes/                 # Modular routers (health, auth, student, papers, textbooks, pdfJobs, admin, ai)
│   ├── services/               # Atomic serialized store, disk/chunk storage, PDF worker, Gemini retries/fallback
│   ├── utils/                  # Structured secret-redacting logger & input/PDF validators
│   ├── examEngine.ts           # Board exam assembly, adaptive engine & question bank routes
│   └── index.ts                # Express + Vite/dist entry point
├── src/                        # React 19 + TypeScript + Tailwind v4 frontend
│   ├── components/             # Exam hall, calculators, PDF reader, admin panels, layout
│   ├── context/                # EduContext & chunked UploadContext
│   ├── data/                   # STBB syllabus, blueprints, formulas, diagrams, offline lookup
│   ├── lib/                    # Firebase SDK client & Firestore sync helpers
│   ├── pages/                  # Learning modules, AI Tutor, Admin Console
│   └── utils/                  # Pure XP/achievement helpers & PDF utilities
├── docs/                       # Architecture, exhibition, and security documentation
├── firestore.rules             # Default-deny, owner-isolated, schema-validated Firestore rules
└── firebase-blueprint.json     # Firestore schema documentation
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
- In production (`NODE_ENV=production`), `SESSION_SECRET` (>= 32 chars) is mandatory at startup, and `/api/auth/admin-bootstrap` returns `403` unless a matching one-time `ADMIN_SETUP_TOKEN` is supplied (while `ADMIN_PASSCODE` is unset).

### Verification Scripts
| Script | Purpose |
| --- | --- |
| `npm run typecheck` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run lint` | Run ESLint across `src/`, `server/`, and `firestore.rules` |
| `npm test` | Run Vitest unit & component tests |
| `npm run build` | Build production client (`dist/`) and server (`dist-server/`) |

---

## Security & Documentation
- [Firestore Security Specification](docs/security_spec.md)
- [Exhibition Presentation Guide](docs/EXHIBITION_GUIDE.md)
- [Pre-Upgrade Manifest](docs/pre-upgrade-manifest.json)
- [Contributing Guide](CONTRIBUTING.md)
- [License (MIT)](LICENSE)
