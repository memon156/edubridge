# Demo Readiness Checklist

Use this short checklist before showing EduBridge Pakistan 3.0 to teachers, judges, or students.

## 1. Server is running
- [ ] Run `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` with zero errors.
- [ ] Start the app and open the home page in a fresh browser tab.
- [ ] Confirm the top bar loads with **navy header**, **saffron active tab**, **Dark mode toggle**, and **Lite mode toggle**.
- [ ] Confirm `/api/health` returns `status: ok`.

## 2. Textbooks & papers are ready
- [ ] Open **Admin Console → System Status** and confirm whether uploaded PDFs are stored on local server disk or Firebase Storage.
- [ ] Confirm every textbook or past paper you plan to open during the demo actually loads in the PDF viewer (page 1 renders cleanly).
- [ ] Check that practice questions without a real textbook page or paper year clearly show **"Practice (not board-verified)"**.
- [ ] Check that sample charts and estimated mark splits clearly display **"Demo data"** / **"Estimated weightage, not official"**.

## 3. AI Tutor key & polite fallback
- [ ] If demonstrating live AI replies, confirm `GEMINI_API_KEY` is set in the server environment (never in client code or Git).
- [ ] Test asking a question **without** `GEMINI_API_KEY` (or while disconnected):
  - Confirm there are **no raw error messages** or stack traces.
  - Confirm the app shows a friendly notice and automatically falls back to the **built-in offline syllabus lookup**.

## 4. Offline & Lite mode test
- [ ] Save one note, paper, or textbook chapter using **Save offline**.
- [ ] Turn on browser Offline mode (DevTools → Network → Offline, or airplane mode on a phone).
- [ ] Confirm the offline banner appears and you can still open:
  - **Saved Offline** items
  - **Maths step-by-step solver** (`/app/formulas`)
  - **Short/long answer checker** (`/app/qa`)
  - **Offline syllabus lookup** in the AI Tutor
- [ ] Toggle **Lite mode** ON in the top bar and reload the page:
  - Confirm diagrams in Diagram Studio are hidden behind the **"Show this diagram"** button.
  - Confirm the Lite mode choice persists after reloading.

## 5. Phone test (360px wide)
- [ ] Open the app on a real phone or Chrome DevTools at **360 × 740**.
- [ ] Verify there is **no horizontal scrolling** on Home, Past Papers, Practice Tests, Maths Solver, Q&A, Planner, and Progress.
- [ ] Verify the **sticky top bar** tabs scroll sideways smoothly and the active tab is highlighted in **saffron**.
- [ ] Verify all buttons and inputs are comfortable to tap (minimum **44px** height).
- [ ] Test **Urdu / RTL** switch and **Dark mode** toggle (both manual and following phone system setting).
- [ ] Verify keyboard focus outlines are clearly visible when tabbing through controls on desktop.
