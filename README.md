# EduBridge Pakistan 3.0 — Complete Smart Learning Ecosystem

EduBridge Pakistan 3.0 is a full-stack React, TypeScript, Tailwind CSS, and Node.js/Express educational platform tailored for **Sindh Board Matric Class 9 & 10** students (**BISE Hyderabad**, **BSEK Karachi**, and **Sindh Textbook Board**).

---

## Key Features

- **Student Dashboard**: Editable student name, KPI metrics, Recharts weekly study activity, chapter progress, exam countdown, demo & reset data controls.
- **Past Paper Library & Saved Papers**: Filter by Class, Subject, Board, and transparent verification status; PDF upload, preview, download, and personal bookmarks.
- **Practice Test Centre**: Class 9 & 10 MCQ banks (Biology Ch 1, Gaseous Exchange, Physics, Chemistry, Mathematics) in 5/10/20/40 question tests, timed exam mode, instant feedback, AI custom MCQs, result certificates, and weak-topic planner sync.
- **Solved Questions & Answers**: Board-style Section A/B/C answers with copy-to-clipboard, print mode, bookmarking, and AI deeper breakdowns.
- **Science Diagram Studio**: Interactive labeled SVG diagrams (Respiratory System, Plant Cell, Motor Neuron, Urinary System, Heart, Ohm's Law Circuit, Prism Optics, Bohr Atom, pH Scale) with zoom and SVG/PNG download.
- **Paper Intelligence**: Illustrative sample topic emphasis charts (explicitly labeled as sample data) and revision priorities.
- **Notes Library**: Autosave editor, folders, tags, search, Markdown/PDF print export, and Gemini AI summarization.
- **AI Study Assistant + Offline Tutor**: Server-side `@google/genai` (`gemini-4-hydrogen`) streaming tutor with built-in offline topic search fallback.
- **Study Planner & Formula Calculators**: Tasks, overdue indicators, weekly/4-week calendar, study session logger, and verified numerical calculators (`F=ma`, `V=IR`, `v=d/t`, Pythagoras, Area of Triangle, Moles, Photosynthesis, Respiration, Kinetic Energy, Wave Speed, Quadratic Formula).
- **Bilingual English / Urdu (RTL)**: Complete interface translation with `dir="rtl"` and `Noto Nastaliq Urdu` typography.

---

## Local Development

```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY in .env
npm run dev
```

The Express + Vite dev server listens on `http://localhost:3000`.

---

## Hostinger Production Deployment Guide

> **Important:** Uploading a React `dist/` bundle to Hostinger **Static/Shared Hosting** only serves static files and **will not run Node.js API routes (`/api/ai/*`, `/api/auth/*`, `/api/papers/*`)**. Deploy the backend on **Hostinger Node.js Web Hosting** or **Hostinger VPS**.

### Option A: Single-Origin Full-Stack Deployment (Hostinger Node.js / VPS — Recommended)

1. **Build the React Frontend:**
   ```bash
   npm install
   npm run build
   ```
   This outputs optimized static assets into `dist/`.

2. **Configure Environment Variables (on server / Hostinger panel):**
   - `NODE_ENV=production`
   - `PORT=3000` (or the port assigned by Hostinger / reverse proxy)
   - `GEMINI_API_KEY=<your-google-ai-studio-key>`
   - `ADMIN_PASSCODE=<your-secure-admin-passcode>` (optional; if omitted, claim it once in `/app/admin`)
   - `SESSION_SECRET=<random-64-char-hex-secret>`

3. **Run the Server:**
   ```bash
   npm start
   ```
   `server.ts` serves both `/api/*` endpoints and the compiled `dist/` SPA with automatic fallback to `dist/index.html` for React Router paths (`/app/*`).

4. **Persistent Storage:**
   - Ensure `/data` and `/uploads/papers` directories are writable and preserved across deployments.

### Option B: Separated Frontend (Hostinger Static) + Backend (Node.js/VPS) + PostgreSQL/Supabase

- Run the SQL migration in `supabase/migrations/001_initial_schema.sql` against your PostgreSQL/Supabase instance to provision all 18 relational tables and Row-Level Security policies.
- Host `dist/` on static hosting (with an `.htaccess` rewrite rule routing non-file requests to `/index.html` for SPA routing) and proxy `/api/*` requests to your Node.js Express server.
