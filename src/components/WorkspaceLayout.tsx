import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  ChevronDown,
  ClipboardCheck,
  CloudOff,
  FileText,
  GraduationCap,
  HardDrive,
  History,
  Home,
  ImageOff,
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
  User,
  X,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useEdu } from '../context/EduContext';
import { useUploads } from '../context/UploadContext';
import { FORMULAS } from '../data/formulas';
import { OfflineStatusBanner } from './OfflineStatusBanner';
import { PWAInstallButton } from './PWAInstallButton';

interface NavSubItem {
  to: string;
  labelKey: string;
  fallbackLabel?: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface MainTab {
  id: 'home' | 'learn' | 'practice' | 'papers' | 'ask-ai' | 'plan';
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPaths: string[];
  children: NavSubItem[];
}

const MAIN_TABS: MainTab[] = [
  {
    id: 'home',
    label: 'Home',
    to: '/app',
    icon: LayoutDashboard,
    matchPaths: ['/app'],
    children: [],
  },
  {
    id: 'learn',
    label: 'Learn',
    to: '/app/lectures',
    icon: BookOpen,
    matchPaths: [
      '/app/lectures',
      '/app/subjects',
      '/app/textbooks',
      '/app/notes',
      '/app/diagrams',
      '/app/formulas',
    ],
    children: [
      { to: '/app/lectures', labelKey: 'lectures', icon: PlayCircle },
      { to: '/app/textbooks', labelKey: 'textbooks', icon: BookMarked },
      { to: '/app/notes', labelKey: 'notes', icon: NotebookPen },
      { to: '/app/diagrams', labelKey: 'diagrams', icon: Atom },
      { to: '/app/formulas', labelKey: 'formulas', icon: Calculator },
      { to: '/app/subjects', labelKey: 'subjects', icon: GraduationCap },
    ],
  },
  {
    id: 'practice',
    label: 'Practice',
    to: '/app/tests',
    icon: ClipboardCheck,
    matchPaths: ['/app/tests', '/app/language-practice', '/app/qa'],
    children: [
      { to: '/app/tests', labelKey: 'practiceTests', icon: ClipboardCheck },
      { to: '/app/language-practice', labelKey: 'languagePractice', icon: Languages },
      { to: '/app/qa', labelKey: 'solvedQa', icon: BookOpen },
    ],
  },
  {
    id: 'papers',
    label: 'Papers',
    to: '/app/papers',
    icon: FileText,
    matchPaths: ['/app/papers', '/app/intelligence'],
    children: [
      { to: '/app/papers', labelKey: 'pastPapers', icon: FileText },
      { to: '/app/intelligence', labelKey: 'intelligence', icon: BarChart3 },
    ],
  },
  {
    id: 'ask-ai',
    label: 'Ask AI',
    to: '/app/assistant',
    icon: Sparkles,
    matchPaths: ['/app/assistant'],
    children: [],
  },
  {
    id: 'plan',
    label: 'Plan',
    to: '/app/planner',
    icon: CalendarCheck,
    matchPaths: ['/app/planner', '/app/progress'],
    children: [
      { to: '/app/planner', labelKey: 'planner', icon: CalendarCheck },
      { to: '/app/progress', labelKey: 'studyProgress', icon: CheckCircle2 },
    ],
  },
];

const SECONDARY_LINKS: NavSubItem[] = [
  { to: '/app/saved', labelKey: 'savedPapers', icon: Bookmark },
  { to: '/app/saved-offline', labelKey: 'savedOffline', icon: HardDrive },
  { to: '/app/history', labelKey: 'studyProgress', fallbackLabel: 'History', icon: History },
  { to: '/app/profile', labelKey: 'profile', icon: Settings },
  { to: '/app/about', labelKey: 'about', icon: Info },
];

const ALL_NAV_ITEMS: NavSubItem[] = [
  { to: '/app', labelKey: 'dashboard', icon: LayoutDashboard },
  ...MAIN_TABS.flatMap((tab) => tab.children),
  { to: '/app/assistant', labelKey: 'aiAssistant', icon: Sparkles },
  ...SECONDARY_LINKS,
];

function isPathMatch(pathname: string, candidate: string): boolean {
  if (candidate === '/app') return pathname === '/app' || pathname === '/app/';
  return pathname === candidate || pathname.startsWith(`${candidate}/`);
}

export const WorkspaceLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    t,
    language,
    setLanguage,
    darkMode,
    toggleDarkMode,
    liteMode,
    toggleLiteMode,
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
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const profileMenuRef = useRef<HTMLDivElement>(null);
  const notifMenuRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const activeUploadQueueCount = jobStats.processing + jobStats.failed;
  const isAdmin = authSession?.role === 'admin';

  // Close menus on route change
  useEffect(() => {
    setProfileMenuOpen(false);
    setNotifOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  // Close menus on outside click or Escape key
  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (profileMenuOpen && profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false);
      }
      if (notifOpen && notifMenuRef.current && !notifMenuRef.current.contains(target)) {
        setNotifOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
        setNotifOpen(false);
        setMobileOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen, notifOpen]);

  const activeMainTab = useMemo<MainTab | null>(() => {
    for (const tab of MAIN_TABS) {
      if (tab.matchPaths.some((p) => isPathMatch(location.pathname, p))) {
        return tab;
      }
    }
    return null;
  }, [location.pathname]);

  const isSecondaryRouteActive = useMemo(
    () =>
      SECONDARY_LINKS.some((item) => isPathMatch(location.pathname, item.to)) ||
      isPathMatch(location.pathname, '/app/admin'),
    [location.pathname]
  );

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
    if (location.pathname === '/app/admin') return t('adminConsole');
    if (location.pathname === '/app/history') return 'History';
    const matched = ALL_NAV_ITEMS.find((item) => item.to === location.pathname);
    return matched ? matched.fallbackLabel || t(matched.labelKey) : t('dashboard');
  }, [location.pathname, t]);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-navy text-[#F1F6F7] dark:bg-navy-deep">
      <div className="flex items-center justify-between border-b border-navy-soft px-5 py-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-saffron rounded-md"
        >
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            {t('brandName')}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-white/80 hover:bg-navy-soft hover:text-white"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-navy-soft space-y-2.5">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            navigate('/app/profile');
          }}
          className="flex w-full min-h-[44px] items-center gap-3 rounded-xl bg-navy-soft/80 px-3 py-2.5 border border-white/10 text-start hover:bg-navy-soft transition-colors"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-saffron text-sm font-bold text-navy">
            {profile.name.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{profile.name}</p>
            <p className="truncate text-xs text-white/75">
              {profile.classLevel === '9' ? t('class9') : t('class10')} · {profile.board}
            </p>
          </div>
        </button>

        {/* Mobile Drawer Quick Search */}
        <div className="relative md:hidden">
          <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/60" />
          <input
            type="search"
            value={globalQuery}
            onChange={(e) => setGlobalQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full min-h-[44px] rounded-lg border border-white/20 bg-navy-deep ps-9 pe-3 py-2 text-xs text-white placeholder:text-white/60 focus:border-saffron focus:outline-none"
          />
          {searchResults.length > 0 && (
            <div className="mt-1.5 max-h-48 overflow-y-auto rounded-xl border border-white/15 bg-navy p-1 space-y-0.5">
              {searchResults.map((res, idx) => (
                <button
                  key={`mob-${res.path}-${idx}`}
                  type="button"
                  onClick={() => {
                    setGlobalQuery('');
                    setMobileOpen(false);
                    navigate(res.path);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs hover:bg-navy-soft"
                >
                  <span className="truncate font-medium text-white">{res.title}</span>
                  <span className="shrink-0 text-[11px] text-saffron">{res.category}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 6 Main Tabs */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5" aria-label="Workspace navigation">
        {MAIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const isGroupActive = activeMainTab?.id === tab.id;
          return (
            <div key={tab.id} className="space-y-1">
              <NavLink
                to={tab.to}
                end={tab.to === '/app'}
                onClick={() => setMobileOpen(false)}
                className={`flex min-h-[44px] items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  isGroupActive
                    ? 'bg-saffron text-navy font-bold shadow-sm'
                    : 'text-white/85 hover:bg-navy-soft hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </NavLink>

              {isGroupActive && tab.children.length > 0 && (
                <div className="ms-4 ps-3 border-s border-white/20 space-y-0.5 py-0.5">
                  {tab.children.map((sub) => {
                    const SubIcon = sub.icon;
                    return (
                      <NavLink
                        key={sub.to}
                        to={sub.to}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `flex min-h-[44px] lg:min-h-[36px] items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-teal text-white font-bold'
                              : 'text-white/75 hover:bg-navy-soft hover:text-white'
                          }`
                        }
                      >
                        <SubIcon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{sub.fallbackLabel || t(sub.labelKey)}</span>
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Secondary Account/Menu Links */}
        <div className="border-t border-navy-soft pt-3 mt-3 space-y-0.5">
          <p className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-white/60">
            Account &amp; More
          </p>
          {SECONDARY_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[44px] lg:min-h-[38px] items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-teal text-white font-bold'
                      : 'text-white/80 hover:bg-navy-soft hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.fallbackLabel || t(item.labelKey)}</span>
              </NavLink>
            );
          })}

          {isAdmin && (
            <>
              <NavLink
                to="/app/admin"
                end
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[44px] lg:min-h-[38px] items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive && !location.search.includes('tab=pdf-uploads')
                      ? 'bg-teal text-white font-bold'
                      : 'text-white/80 hover:bg-navy-soft hover:text-white'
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
                  `flex min-h-[44px] lg:min-h-[38px] items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    location.pathname === '/app/admin' && location.search.includes('tab=pdf-uploads')
                      ? 'bg-teal text-white font-bold'
                      : 'text-white/80 hover:bg-navy-soft hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Upload className="h-4 w-4 shrink-0" />
                  <span className="truncate">PDF Uploads</span>
                </span>
                {activeUploadQueueCount > 0 && (
                  <span className="font-mono text-xs font-bold text-saffron tabular-nums">
                    {activeUploadQueueCount}
                  </span>
                )}
              </NavLink>
            </>
          )}
        </div>
      </nav>

      <div className="border-t border-navy-soft p-3 pb-safe space-y-2">
        <div className="flex items-center justify-between px-2 text-xs text-white/80">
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
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
          ) : (
            <CloudOff className="h-3.5 w-3.5 shrink-0 text-saffron" />
          )}
        </div>
        <PWAInstallButton variant="sidebar" />
        {!authSession && (
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-saffron px-3 py-2 text-xs font-bold text-navy hover:bg-saffron-hover transition-colors"
          >
            {t('signIn')} / {t('register')}
          </button>
        )}
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-xs font-medium text-white/85 hover:bg-navy-soft hover:text-white transition-colors"
        >
          <Home className="h-3.5 w-3.5" />
          <span>{t('backToLanding')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-navy dark:bg-[#0B1622] dark:text-[#F1F6F7] flex overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-e border-navy-soft sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-navy-deep/75 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-navy-soft bg-navy text-white shadow-sm dark:bg-navy-deep px-2.5 sm:px-4 lg:px-6 pt-1.5 sm:pt-2.5 pb-1.5 sm:pb-2.5 no-print">
          <div className="flex items-center justify-between gap-1.5 sm:gap-3">
            <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/20 text-white hover:bg-navy-soft shrink-0"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="font-display text-sm sm:text-lg font-bold tracking-tight text-white truncate">
                {currentTitle}
              </h1>
            </div>

            {/* Global Search (Desktop & Tablet) */}
            <div className="relative hidden md:block w-64 lg:w-80 xl:w-96 shrink">
              <Search className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
              <input
                type="search"
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                className="w-full min-h-[40px] rounded-lg border border-white/20 bg-surface ps-9 pe-3 py-2 text-sm text-navy placeholder:text-muted focus:border-saffron focus:outline-none dark:border-navy-soft dark:bg-navy-deep dark:text-white dark:placeholder:text-white/50"
              />
              {searchResults.length > 0 && (
                <div className="absolute top-full mt-1.5 w-full rounded-xl border border-slate-200 bg-surface shadow-xl dark:border-navy-soft dark:bg-navy p-1.5 z-50">
                  {searchResults.map((res, idx) => (
                    <button
                      key={`${res.path}-${idx}`}
                      type="button"
                      onClick={() => {
                        setGlobalQuery('');
                        navigate(res.path);
                      }}
                      className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-start text-xs hover:bg-canvas dark:hover:bg-navy-soft"
                    >
                      <span className="truncate font-medium text-navy dark:text-white">{res.title}</span>
                      <span className="shrink-0 text-teal dark:text-saffron font-semibold">{res.category}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Header Controls */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleLiteMode}
                aria-pressed={liteMode}
                title={liteMode ? 'Lite mode is ON (diagrams and heavy images hidden)' : 'Turn on Lite mode'}
                className={`inline-flex min-h-[44px] min-w-[44px] sm:min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2 sm:px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  liteMode
                    ? 'border-saffron bg-saffron text-navy font-bold'
                    : 'border-white/20 text-white/90 hover:bg-navy-soft'
                }`}
              >
                <ImageOff className="h-4 w-4 shrink-0" />
                <span className="hidden xl:inline">Lite mode</span>
              </button>

              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
                className="inline-flex min-h-[44px] min-w-[44px] sm:min-w-0 items-center justify-center gap-1.5 rounded-lg border border-white/20 px-2 sm:px-2.5 py-1.5 text-xs font-semibold text-white/90 hover:bg-navy-soft whitespace-nowrap"
                aria-label={t('languageLabel')}
              >
                <Languages className="h-4 w-4 text-saffron" />
                <span className="hidden xl:inline">{t('languageLabel')}</span>
              </button>

              <button
                type="button"
                onClick={toggleDarkMode}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/20 text-white/90 hover:bg-navy-soft"
                aria-label={darkMode ? t('lightMode') : t('darkMode')}
              >
                {darkMode ? <Sun className="h-4 w-4 text-saffron" /> : <Moon className="h-4 w-4" />}
              </button>

              <div className="relative" ref={notifMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setProfileMenuOpen(false);
                  }}
                  className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/20 text-white/90 hover:bg-navy-soft"
                  aria-label={t('notifications')}
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1 end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-saffron px-1 text-[10px] font-bold text-navy tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute end-0 top-full mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-xl border border-slate-200 bg-surface p-3 text-navy shadow-xl dark:border-navy-soft dark:bg-navy dark:text-[#F1F6F7] z-50">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-navy-soft">
                      <span className="text-xs font-bold">{t('notifications')}</span>
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-xs font-semibold text-teal hover:underline dark:text-saffron"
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
                              ? 'bg-canvas text-muted dark:bg-navy-deep dark:text-[#9FB2C2]'
                              : 'bg-teal/10 text-navy dark:bg-navy-soft dark:text-white'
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

              {/* Profile / Secondary Pages Menu */}
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setProfileMenuOpen((o) => !o);
                    setNotifOpen(false);
                  }}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  aria-label="Account and more pages"
                  className={`inline-flex min-h-[44px] min-w-[44px] sm:min-w-0 items-center justify-center gap-1.5 rounded-lg border px-1.5 sm:px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    profileMenuOpen || isSecondaryRouteActive
                      ? 'border-saffron bg-saffron text-navy font-bold'
                      : 'border-white/20 text-white/95 hover:bg-navy-soft'
                  }`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/15 text-[11px] font-bold">
                    {profile.name ? profile.name.slice(0, 1).toUpperCase() : <User className="h-3.5 w-3.5" />}
                  </span>
                  <ChevronDown className="hidden sm:block h-3.5 w-3.5 shrink-0" />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Account menu"
                    className="absolute end-0 top-full mt-2 w-[min(17rem,calc(100vw-1.5rem))] rounded-xl border border-slate-200 bg-surface p-2 text-navy shadow-xl dark:border-navy-soft dark:bg-navy dark:text-[#F1F6F7] z-50 space-y-1"
                  >
                    <div className="px-3 py-2 border-b border-slate-100 dark:border-navy-soft">
                      <p className="truncate text-sm font-bold">{profile.name}</p>
                      <p className="truncate text-[11px] text-muted dark:text-[#9FB2C2]">
                        {profile.classLevel === '9' ? t('class9') : t('class10')} · {profile.board}
                      </p>
                    </div>

                    {SECONDARY_LINKS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className={({ isActive }) =>
                            `flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                              isActive
                                ? 'bg-teal text-white'
                                : 'text-navy hover:bg-canvas dark:text-[#F1F6F7] dark:hover:bg-navy-soft'
                            }`
                          }
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.fallbackLabel || t(item.labelKey)}</span>
                        </NavLink>
                      );
                    })}

                    {isAdmin && (
                      <div className="border-t border-slate-100 dark:border-navy-soft pt-1 space-y-1">
                        <NavLink
                          to="/app/admin"
                          end
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className={({ isActive }) =>
                            `flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                              isActive && !location.search.includes('tab=pdf-uploads')
                                ? 'bg-teal text-white'
                                : 'text-navy hover:bg-canvas dark:text-[#F1F6F7] dark:hover:bg-navy-soft'
                            }`
                          }
                        >
                          <Shield className="h-4 w-4 shrink-0" />
                          <span>{t('adminConsole')}</span>
                        </NavLink>
                        <NavLink
                          to="/app/admin?tab=pdf-uploads"
                          role="menuitem"
                          onClick={() => setProfileMenuOpen(false)}
                          className={() =>
                            `flex min-h-[44px] items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                              location.pathname === '/app/admin' && location.search.includes('tab=pdf-uploads')
                                ? 'bg-teal text-white'
                                : 'text-navy hover:bg-canvas dark:text-[#F1F6F7] dark:hover:bg-navy-soft'
                            }`
                          }
                        >
                          <span className="flex items-center gap-2.5">
                            <Upload className="h-4 w-4 shrink-0" />
                            <span>PDF Uploads</span>
                          </span>
                          {activeUploadQueueCount > 0 && (
                            <span className="font-mono text-xs font-bold text-saffron tabular-nums">
                              {activeUploadQueueCount}
                            </span>
                          )}
                        </NavLink>
                      </div>
                    )}

                    <div className="border-t border-slate-100 dark:border-navy-soft pt-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          navigate('/');
                        }}
                        className="flex min-h-[44px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-muted hover:bg-canvas hover:text-navy dark:text-[#9FB2C2] dark:hover:bg-navy-soft dark:hover:text-white"
                      >
                        <Home className="h-4 w-4 shrink-0" />
                        <span>{t('backToLanding')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Sticky Top Bar: 6 Main Tabs (horizontally scrollable, 44px min tap target) */}
          <nav
            aria-label="Main study tabs"
            className="lg:hidden mt-1.5 -mx-2.5 sm:-mx-4 px-2.5 sm:px-4 pt-1.5 border-t border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {MAIN_TABS.map((tab) => {
              const isActive = activeMainTab?.id === tab.id;
              return (
                <NavLink
                  key={tab.id}
                  to={tab.to}
                  end={tab.to === '/app'}
                  className={`inline-flex min-h-[44px] items-center rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'bg-saffron text-navy font-bold shadow-sm'
                      : 'text-white/85 hover:bg-navy-soft hover:text-white'
                  }`}
                >
                  {tab.label}
                </NavLink>
              );
            })}
          </nav>

          {/* Compact Sub-Tab Row when inside a multi-page group (Learn, Practice, Papers, Plan) */}
          {activeMainTab && activeMainTab.children.length > 0 && (
            <nav
              aria-label={`${activeMainTab.label} sections`}
              className="mt-1.5 -mx-2.5 sm:-mx-4 lg:-mx-6 px-2.5 sm:px-4 lg:px-6 pt-1.5 border-t border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar"
            >
              {activeMainTab.children.map((sub) => (
                <NavLink
                  key={sub.to}
                  to={sub.to}
                  className={({ isActive }) =>
                    `inline-flex min-h-[44px] lg:min-h-[36px] items-center rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'bg-teal text-white font-bold'
                        : 'text-white/75 hover:bg-navy-soft hover:text-white'
                    }`
                  }
                >
                  {sub.fallbackLabel || t(sub.labelKey)}
                </NavLink>
              ))}
            </nav>
          )}
        </header>

        <main className="flex-1 min-w-0 p-3.5 sm:p-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          <OfflineStatusBanner />
          {children}
        </main>

        {/* Mobile Bottom Quick Nav (Matches main study tabs) */}
        <nav
          className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-6 items-center border-t border-navy-soft bg-navy/98 backdrop-blur px-0.5 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:hidden no-print"
          aria-label="Mobile quick actions"
        >
          {MAIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeMainTab?.id === tab.id;
            return (
              <NavLink
                key={tab.id}
                to={tab.to}
                end={tab.to === '/app'}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] min-w-[44px] px-0.5 py-1 rounded-lg text-[10px] font-medium transition-colors ${
                  isActive
                    ? 'bg-saffron text-navy font-bold'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate max-w-full leading-tight whitespace-nowrap">{tab.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
