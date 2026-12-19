/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { BackgroundUploadTray } from './components/BackgroundUploadTray';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PublicLayout } from './components/PublicLayout';
import { SwUpdatePrompt } from './components/SwUpdatePrompt';
import { WorkspaceLayout } from './components/WorkspaceLayout';
import { EduProvider } from './context/EduContext';
import { UploadProvider } from './context/UploadContext';
import { AuthPage } from './pages/AuthPages';
import { LandingPage } from './pages/LandingPage';
import {
  PublicAboutPage,
  PublicAiInfoPage,
  PublicClassesPage,
  PublicContactPage,
  PublicPastPapersPage,
  PublicSubjectsPage,
} from './pages/PublicPages';
import { AboutPage } from './pages/modules/AboutPage';
import { AdminConsolePage } from './pages/modules/AdminConsolePage';
import { AiAssistantPage } from './pages/modules/AiAssistantPage';
import { DashboardPage } from './pages/modules/DashboardPage';
import { DiagramStudioPage } from './pages/modules/DiagramStudioPage';
import { FormulasPage } from './pages/modules/FormulasPage';
import { LanguagePracticePage } from './pages/modules/LanguagePracticePage';
import { LecturesPage } from './pages/modules/LecturesPage';
import { NotesLibraryPage } from './pages/modules/NotesLibraryPage';
import { PaperIntelligencePage } from './pages/modules/PaperIntelligencePage';
import { PapersPage } from './pages/modules/PapersPage';
import { PracticeTestsPage } from './pages/modules/PracticeTestsPage';
import { ProfileSettingsPage } from './pages/modules/ProfileSettingsPage';
import { ProgressPage } from './pages/modules/ProgressPage';
import { SavedOfflinePage } from './pages/modules/SavedOfflinePage';
import { SolvedQaPage } from './pages/modules/SolvedQaPage';
import { StudyPlannerPage } from './pages/modules/StudyPlannerPage';
import { SubjectsPage } from './pages/modules/SubjectsPage';
import { TextbooksPage } from './pages/modules/TextbooksPage';

const ROUTE_META: Array<{ match: string; title: string; desc: string }> = [
  {
    match: '/app/textbooks',
    title: 'STBB Textbooks Library | EduBridge Pakistan',
    desc: 'Class 9 and Class 10 Sindh Textbook Board (STBB) textbooks, chapter outlines, definitions, and official PDFs.',
  },
  {
    match: '/app/notes',
    title: 'Notes Library | EduBridge Pakistan',
    desc: 'Structured 12-section Sindh Board study notes, official STB notes PDFs, and personal student notebooks.',
  },
  {
    match: '/app/tests',
    title: 'Practice & Board Exam Hub | EduBridge Pakistan',
    desc: 'Topic-wise, chapter-wise, and full-book MCQs, Section B/C written tests, and timed Sindh Board exam simulations.',
  },
  {
    match: '/app/diagrams',
    title: 'Science & Math Diagram Studio | EduBridge Pakistan',
    desc: 'Interactive labeled SVG diagrams for Biology, Physics, Chemistry, and Mathematics Class 9 & 10.',
  },
  {
    match: '/app/assistant',
    title: 'Gemini AI Study Assistant | EduBridge Pakistan',
    desc: 'Live bilingual AI tutor for Sindh Board Class 9 & 10 with 9 specialized academic answer modes.',
  },
  {
    match: '/app/papers',
    title: 'Past Papers & Model Papers | EduBridge Pakistan',
    desc: 'BISE Hyderabad and BSEK Karachi Class 9 & 10 past papers and model papers with PDF preview.',
  },
  {
    match: '/app/lectures',
    title: 'STBB Syllabus Lectures | EduBridge Pakistan',
    desc: 'Follow Class 9 & 10 chapters and topics in official STBB order with notes, solved examples, and practice MCQs.',
  },
  {
    match: '/app/language-practice',
    title: 'English, Urdu & Sindhi Practice | EduBridge Pakistan',
    desc: 'Multilingual grammar, essay, letter, short and long answer writing workspace with RTL support and AI suggestions.',
  },
  {
    match: '/app',
    title: 'Student Workspace | EduBridge Pakistan',
    desc: 'Your personalized Sindh Board Class 9 & 10 Matric learning dashboard.',
  },
];

const RouteMetaUpdater: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    const matched = ROUTE_META.find((r) => pathname.startsWith(r.match));
    document.title =
      matched?.title || 'EduBridge Pakistan — Learn Smarter. Achieve More. | Sindh Board Class 9 & 10';
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && matched?.desc) {
      metaDesc.setAttribute('content', matched.desc);
    }
  }, [pathname]);
  return null;
};

export default function App() {
  return (
    <ErrorBoundary>
      <EduProvider>
        <BrowserRouter>
          <UploadProvider>
            <RouteMetaUpdater />
            <Routes>
              {/* Public Marketing & Syllabus Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/about" element={<PublicAboutPage />} />
              <Route path="/classes" element={<PublicClassesPage />} />
              <Route path="/classes/:classLevel" element={<PublicClassesPage />} />
              <Route path="/subjects" element={<PublicSubjectsPage />} />
              <Route path="/past-papers" element={<PublicPastPapersPage />} />
              <Route path="/ai-assistant" element={<PublicAiInfoPage />} />
              <Route path="/contact" element={<PublicContactPage />} />
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/register" element={<AuthPage mode="register" />} />
              <Route
                path="/admin"
                element={
                  <PublicLayout>
                    <div className="mx-auto max-w-[1100px] px-6 py-12">
                      <AdminConsolePage />
                    </div>
                  </PublicLayout>
                }
              />

              {/* Student Smart Learning Workspace Routes */}
              <Route
                path="/app/*"
                element={
                  <WorkspaceLayout>
                    <Routes>
                      <Route index element={<DashboardPage />} />
                      <Route path="lectures" element={<LecturesPage />} />
                      <Route path="textbooks" element={<TextbooksPage />} />
                      <Route path="subjects" element={<SubjectsPage />} />
                      <Route path="papers" element={<PapersPage />} />
                      <Route path="saved" element={<PapersPage savedOnly />} />
                      <Route path="saved-offline" element={<SavedOfflinePage />} />
                      <Route path="tests" element={<PracticeTestsPage />} />
                      <Route path="language-practice" element={<LanguagePracticePage />} />
                      <Route path="qa" element={<SolvedQaPage />} />
                      <Route path="diagrams" element={<DiagramStudioPage />} />
                      <Route path="intelligence" element={<PaperIntelligencePage />} />
                      <Route path="notes" element={<NotesLibraryPage />} />
                      <Route path="assistant" element={<AiAssistantPage />} />
                      <Route path="planner" element={<StudyPlannerPage />} />
                      <Route path="formulas" element={<FormulasPage />} />
                      <Route path="progress" element={<ProgressPage />} />
                      <Route path="history" element={<ProgressPage />} />
                      <Route path="about" element={<AboutPage />} />
                      <Route path="profile" element={<ProfileSettingsPage />} />
                      <Route path="admin" element={<AdminConsolePage />} />
                      <Route path="*" element={<Navigate to="/app" replace />} />
                    </Routes>
                  </WorkspaceLayout>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <BackgroundUploadTray />
            <SwUpdatePrompt />
          </UploadProvider>
        </BrowserRouter>
      </EduProvider>
    </ErrorBoundary>
  );
}
