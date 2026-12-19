import React, { useMemo, useState } from 'react';
import {
  Atom,
  BarChart3,
  Bell,
  BookMarked,
  Bookmark,
  BookOpen,
  Calculator,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  CloudOff,
  FileText,
  GraduationCap,
  HardDrive,
  Home,
  Info,
  Languages,
  LayoutDashboard,
  Menu,
  Moon,
  NotebookPen,
  PlayCircle,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEdu } from '../context/EduContext';
import { useUploads } from '../context/UploadContext';
import { FORMULAS } from '../data/formulas';
import { OfflineStatusBanner } from './OfflineStatusBanner';
import { PWAInstallButton } from './PWAInstallButton';

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Learn',
    items: [
      { to: '/app', labelKey: 'dashboard', icon: LayoutDashboard },
      { to: '/app/lectures', labelKey: 'lectures', icon: PlayCircle },
      { to: '/app/subjects', labelKey: 'subjects', icon: GraduationCap },
      { to: '/app/textbooks', labelKey: 'textbooks', icon: BookMarked },
      { to: '/app/notes', labelKey: 'notes', icon: NotebookPen },
      { to: '/app/qa', labelKey: 'solvedQa', icon: BookOpen },
    ],
  },
  {
    title: 'Practice',
    items: [
      { to: '/app/papers', labelKey: 'pastPapers', icon: FileText },
      { to: '/app/tests', labelKey: 'practiceTests', icon: ClipboardCheck },
      { to: '/app/language-practice', labelKey: 'languagePractice', icon: Languages },
      { to: '/app/intelligence', labelKey: 'intelligence', icon: BarChart3 },
      { to: '/app/diagrams', labelKey: 'diagrams', icon: Atom },
      { to: '/app/formulas', labelKey: 'formulas', icon: Calculator },
    ],
  },
  {
    title: 'Tools',
    items: [
      { to: '/app/assistant', labelKey: 'aiAssistant', icon: Sparkles },
      { to: '/app/planner', labelKey: 'planner', icon: CalendarCheck },
      { to: '/app/progress', labelKey: 'studyProgress', icon: CheckCircle2 },
    ],
  },
  {
    title: 'Account',
    items: [
      { to: '/app/saved', labelKey: 'savedPapers', icon: Bookmark },
      { to: '/app/saved-offline', labelKey: 'savedOffline', icon: HardDrive },
      { to: '/app/profile', labelKey: 'profile', icon: Settings },
      { to: '/app/about', labelKey: 'about', icon: Info },
    ],
  },
];

const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export const WorkspaceLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    t,
    language,
    setLanguage,
    darkMode,
    toggleDarkMode,
    profile,
    isOnline,
    pendingSyncCount,
    authSession,
    notifications,
    markAllNotificationsRead,
    allPapers,
    allTextbooks,
    uploadedNotes,
    allMcqs,
    allSolvedQa,
    notes,
  } = useEdu();
  const { jobStats } = useUploads();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeUploadQueueCount = jobStats.processing + jobStats.failed;
  const isAdmin = authSession?.role === 'admin';

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: Array<{ title: string; category: string; path: string }> = [];
    allTextbooks
      .filter(
        (tb) =>
          tb.title.toLowerCase().includes(q) ||
          tb.chaptersList.some((c) => c.toLowerCase().includes(q)) ||
          (tb.extractedSnippet || '').toLowerCase().includes(q) ||
          (tb.extractedText || '').toLowerCase().includes(q)
      )
      .slice(0, 3)
      .forEach((tb) => results.push({ title: tb.title, category: t('textbooks'), path: '/app/textbooks' }));
    allPapers
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.board.toLowerCase().includes(q) ||
          (p.extractedSnippet || '').toLowerCase().includes(q) ||
          (p.extractedText || '').toLowerCase().includes(q)
      )
      .slice(0, 2)
      .forEach((p) => results.push({ title: p.title, category: t('pastPapers'), path: '/app/papers' }));
    uploadedNotes
      .filter(
        (un) =>
          un.title.toLowerCase().includes(q) ||
          un.chapter.toLowerCase().includes(q) ||
          un.board.toLowerCase().includes(q) ||
          (un.extractedSnippet || '').toLowerCase().includes(q) ||
          (un.extractedText || '').toLowerCase().includes(q)
      )
      .slice(0, 2)
      .forEach((un) =>
        results.push({
          title: un.title,
          category: t('notes'),
          path: `/app/notes?note=${encodeURIComponent(un.id)}`,
        })
      );
    allSolvedQa
      .filter((s) => s.question.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((s) => results.push({ title: s.question, category: t('solvedQa'), path: '/app/qa' }));
    FORMULAS.filter((f) => f.name.toLowerCase().includes(q) || f.equation.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((f) => results.push({ title: `${f.name} (${f.equation})`, category: t('formulas'), path: '/app/formulas' }));
    notes
      .filter((n) => n.title.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((n) => results.push({ title: n.title, category: t('notes'), path: '/app/notes' }));
    allMcqs
      .filter((m) => m.question.toLowerCase().includes(q) || m.topic.toLowerCase().includes(q))
      .slice(0, 2)
      .forEach((m) => results.push({ title: m.topic, category: t('practiceTests'), path: '/app/tests' }));
    return results.slice(0, 8);
  }, [globalQuery, allTextbooks, allPapers, uploadedNotes, allSolvedQa, allMcqs, notes, t]);

  const currentTitle = useMemo(() => {
    const matched = NAV_ITEMS.find((item) => item.to === location.pathname);
    if (location.pathname === '/app/admin') return t('adminConsole');
    if (location.pathname === '/app/history') return t('studyProgress');
    return matched ? t(matched.labelKey) : t('dashboard');
  }, [location.pathname, t]);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0D1B2D] text-[#F8FAFC]">
      <div className="flex items-center justify-between border-b border-[#1E3554] px-5 py-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28C7F7] rounded-md"
        >
          <span className="font-display text-base font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap">
            {t('brandName')}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#A8B7CA] hover:bg-[#12243A] hover:text-white"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-[#1E3554] space-y-2.5">
        <div className="flex items-center gap-3 rounded-xl bg-[#12243A] px-3 py-2.5 border border-[#1E3554]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#28C7F7] text-sm font-bold text-[#07111F]">
            {profile.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#F8FAFC]">{profile.name}</p>
            <p className="truncate text-xs text-[#A8B7CA]">
              {profile.classLevel === '9' ? t('class9') : t('class10')} · {profile.board}
            </p>
          </div>
        </div>

        {/* Mobile Drawer Quick Search */}
        <div className="relative md:hidden">
          <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#A8B7CA]" />
          <input
            type="search"
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full rounded-lg border border-[#1E3554] bg-[#07111F] ps-9 pe-3 py-2 text-xs text-[#F8FAFC] placeholder:text-[#A8B7CA]/70 focus:border-[#28C7F7] focus:outline-none"
          />
          {searchResults.length > 0 && (
            <div className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-[#1E3554] bg-[#12243A] p-1 space-y-0.5">
              {searchResults.map((res, idx) => (
                <button
                  key={`mob-${res.path}-${idx}`}
                  type="button"
                  onClick={() => {
                    setGlobalQuery('');
                    setMobileOpen(false);
                    navigate(res.path);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs hover:bg-[#0D1B2D]"
                >
                  <span className="truncate font-medium text-[#F8FAFC]">{res.title}</span>
                  <span className="shrink-0 text-[11px] text-[#28C7F7]">{res.category}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-3" aria-label="Workspace navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-0.5">
            <p className="px-3 pt-1 pb-1 text-[11px] font-semibold tracking-wide text-[#A8B7CA]/75">
              {group.title}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isAiLink = item.to === '/app/assistant';
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/app'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex min-h-[44px] lg:min-h-0 items-center gap-3 rounded-lg px-3 py-2.5 lg:py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? isAiLink
                          ? 'bg-[#8B5CF6] text-white font-semibold shadow-sm'
                          : 'bg-[#28C7F7] text-[#07111F] font-bold shadow-sm'
                        : 'text-[#A8B7CA] hover:bg-[#12243A] hover:text-[#F8FAFC]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t(item.labelKey)}</span>
                </NavLink>
              );
            })}
          </div>
        ))}

        {isAdmin && (
          <div className="space-y-0.5 border-t border-[#1E3554] pt-2.5">
            <p className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-[#A8B7CA]/75">
              Admin
            </p>
            <NavLink
              to="/app/admin"
              end
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive && !location.search.includes('tab=pdf-uploads')
                    ? 'bg-[#28C7F7] text-[#07111F] font-bold'
                    : 'text-[#A8B7CA] hover:bg-[#12243A] hover:text-[#F8FAFC]'
                }`
              }
            >
              <Shield className="h-4 w-4 shrink-0" />
              <span className="truncate">{t('adminConsole')}</span>
            </NavLink>

            <NavLink
              to="/app/admin?tab=pdf-uploads"
              onClick={() => setMobileOpen(false)}
              className={() =>
                `flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                  location.pathname === '/app/admin' && location.search.includes('tab=pdf-uploads')
                    ? 'bg-[#28C7F7] text-[#07111F] font-bold'
                    : 'text-[#A8B7CA] hover:bg-[#12243A] hover:text-[#F8FAFC]'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Upload className="h-4 w-4 shrink-0" />
                <span className="truncate">PDF Uploads</span>
              </span>
              {activeUploadQueueCount > 0 && (
                <span className="font-mono text-xs font-bold text-[#28C7F7] tabular-nums">
                  {activeUploadQueueCount}
                </span>
              )}
            </NavLink>
          </div>
        )}
      </nav>

      <div className="border-t border-[#1E3554] p-3 pb-safe space-y-2">
        <div className="flex items-center justify-between px-2 text-xs text-[#A8B7CA]">
          <span>
            {isOnline
              ? pendingSyncCount > 0
                ? `${pendingSyncCount} ${t('pendingSyncLabel')}`
                : authSession
                ? t('onlineSynced')
                : t('offlineReady')
              : t('offlineBannerTitle').split('—')[0].trim()}
          </span>
          {isOnline ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#22C55E]" />
          ) : (
            <CloudOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          )}
        </div>
        <PWAInstallButton variant="sidebar" />
        {!authSession && (
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#28C7F7] px-3 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] transition-colors"
          >
            {t('signIn')} / {t('register')}
          </button>
        )}
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#1E3554] px-3 py-2 text-xs font-medium text-[#A8B7CA] hover:bg-[#12243A] hover:text-[#F8FAFC] transition-colors"
        >
          <Home className="h-3.5 w-3.5" />
          <span>{t('backToLanding')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900 dark:bg-[#07111F] dark:text-[#F8FAFC] flex overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-e border-slate-200 dark:border-[#1E3554] sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-[#1E3554] dark:bg-[#0D1B2D]/95 px-2.5 sm:px-4 lg:px-6 py-1.5 sm:py-2.5 no-print">
          <div className="flex items-center justify-between gap-1.5 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 dark:border-[#1E3554] text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#12243A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28C7F7] shrink-0"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="font-display text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {currentTitle}
              </h1>
            </div>

            {/* Global Search */}
            <div className="relative hidden md:block w-72 lg:w-96 shrink">
              <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#28C7F7] focus:bg-white focus:outline-none dark:border-[#1E3554] dark:bg-[#07111F] dark:text-slate-100"
              />
              {searchResults.length > 0 && (
                <div className="absolute top-full mt-1.5 w-full rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#1E3554] dark:bg-[#12243A] p-1.5 z-50">
                  {searchResults.map((res, idx) => (
                    <button
                      key={`${res.path}-${idx}`}
                      type="button"
                      onClick={() => {
                        setGlobalQuery('');
                        navigate(res.path);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-start text-xs hover:bg-slate-100 dark:hover:bg-[#0D1B2D]"
                    >
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">{res.title}</span>
                      <span className="shrink-0 text-slate-400">{res.category}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Header Controls */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
                className="inline-flex min-h-[44px] min-w-[44px] sm:min-w-0 items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-2 sm:px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#12243A] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28C7F7]"
                aria-label={t('languageLabel')}
              >
                <Languages className="h-4 w-4 text-sky-600 dark:text-[#28C7F7]" />
                <span className="hidden sm:inline">{t('languageLabel')}</span>
              </button>

              <button
                type="button"
                onClick={toggleDarkMode}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 dark:border-[#1E3554] text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#12243A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28C7F7]"
                aria-label={darkMode ? t('lightMode') : t('darkMode')}
              >
                {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 dark:border-[#1E3554] text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#12243A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#28C7F7]"
                  aria-label={t('notifications')}
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#28C7F7] px-1 text-[10px] font-bold text-[#07111F] tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute end-0 top-full mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-[#1E3554] dark:bg-[#12243A] z-50">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#1E3554]">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{t('notifications')}</span>
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-xs font-medium text-sky-700 hover:underline dark:text-[#28C7F7]"
                      >
                        {t('markAllRead')}
                      </button>
                    </div>
                    <div className="mt-2 max-h-64 overflow-y-auto space-y-2">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-lg p-2.5 text-xs ${
                            n.read
                              ? 'bg-slate-50 text-slate-600 dark:bg-[#0D1B2D] dark:text-[#A8B7CA]'
                              : 'bg-sky-50 text-slate-900 dark:bg-[#0D1B2D] dark:text-[#F8FAFC]'
                          }`}
                        >
                          <p className="font-semibold">{n.title}</p>
                          <p className="mt-0.5 text-[11px] opacity-85">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0 p-3.5 sm:p-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          <OfflineStatusBanner />
          {children}
        </main>

        {/* Mobile Bottom Quick Nav */}
        <nav
          className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 items-center border-t border-slate-200 bg-white/95 backdrop-blur px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:hidden dark:border-[#1E3554] dark:bg-[#0D1B2D]/95 no-print"
          aria-label="Mobile quick actions"
        >
          {[
            { to: '/app', label: t('navShortHome'), icon: LayoutDashboard },
            { to: '/app/papers', label: t('navShortPapers'), icon: FileText },
            { to: '/app/tests', label: t('navShortTests'), icon: ClipboardCheck },
            { to: '/app/assistant', label: t('navShortAi'), icon: Sparkles },
            { to: '/app/planner', label: t('navShortPlanner'), icon: CalendarCheck },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/app'}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-0.5 min-h-[48px] min-w-[44px] px-1 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                    isActive
                      ? 'text-sky-700 dark:text-[#28C7F7] font-semibold'
                      : 'text-slate-600 dark:text-[#A8B7CA] hover:text-slate-900 dark:hover:text-white'
                  }`
                }
              >
                <Icon className="h-[19px] w-[19px] shrink-0" />
                <span className="truncate max-w-full leading-tight whitespace-nowrap">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
