import React, { useState } from 'react';
import {
  FileText,
  GraduationCap,
  Home,
  ImageOff,
  Languages,
  LayoutDashboard,
  Menu,
  Moon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useEdu } from '../context/EduContext';
import { PWAInstallButton } from './PWAInstallButton';

export const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t, language, setLanguage, darkMode, toggleDarkMode, liteMode, toggleLiteMode, authSession } = useEdu();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const navLinks = [
    { to: '/', label: t('navShortHome'), end: true },
    { to: '/classes', label: t('navClasses'), end: false },
    { to: '/subjects', label: t('navSubjects'), end: false },
    { to: '/past-papers', label: t('pastPapers'), end: false },
    { to: '/ai-assistant', label: t('navAiInfo'), end: false },
    { to: '/about', label: t('navAbout'), end: false },
  ];

  const mobileBottomLinks = [
    { to: '/', label: t('navShortHome'), icon: Home },
    { to: '/subjects', label: t('navShortSubjects'), icon: GraduationCap },
    { to: '/past-papers', label: t('navShortPapers'), icon: FileText },
    { to: '/ai-assistant', label: t('navShortAi'), icon: Sparkles },
    { to: '/app', label: t('navShortApp'), icon: LayoutDashboard },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-navy dark:bg-[#0B1622] dark:text-[#F1F6F7] transition-colors overflow-x-clip">
      {/* Sticky navy header with horizontally scrollable tabs on mobile and saffron active highlight */}
      <header className="sticky top-0 z-40 bg-navy text-white border-b border-navy-soft shadow-sm dark:bg-navy-deep">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6 py-2.5">
          <Link
            to="/"
            className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 truncate"
          >
            {t('brandName')}
          </Link>

          <nav
            className="hidden md:flex items-center gap-1 text-sm font-medium"
            aria-label="Main navigation"
          >
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 rounded-lg px-3 py-2 transition-colors ${
                    isActive
                      ? 'bg-saffron text-navy font-bold'
                      : 'text-white/85 hover:bg-navy-soft hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleLiteMode}
              aria-pressed={liteMode}
              title={liteMode ? 'Lite mode is ON (diagrams and heavy images hidden)' : 'Turn on Lite mode to hide diagrams and heavy images'}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                liteMode
                  ? 'border-saffron bg-saffron text-navy font-bold'
                  : 'border-white/20 text-white/90 hover:bg-navy-soft'
              }`}
            >
              <ImageOff className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Lite mode</span>
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={darkMode ? t('lightMode') : t('darkMode')}
              title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/20 text-white/90 hover:bg-navy-soft transition-colors shrink-0"
            >
              {darkMode ? <Sun className="h-4 w-4 text-saffron" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('/app')}
              className="hidden sm:inline-flex min-h-[44px] items-center rounded-lg bg-saffron px-4 py-2 text-xs font-bold text-navy hover:bg-saffron-hover transition-colors whitespace-nowrap shrink-0"
            >
              {t('openWorkspace')}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="md:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/20 text-white hover:bg-navy-soft shrink-0"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile horizontally scrollable tabs with saffron active highlight */}
        <nav
          aria-label="Mobile sections"
          className="md:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-white/10 px-3 py-1.5"
        >
          {navLinks.map((item) => (
            <NavLink
              key={`mob-tab-${item.to}`}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `inline-flex min-h-[44px] items-center rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-saffron text-navy font-bold'
                    : 'text-white/85 hover:bg-navy-soft hover:text-white'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-white/10 bg-navy-deep px-4 py-4 space-y-2">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-saffron text-navy font-bold'
                      : 'text-white/85 hover:bg-navy-soft hover:text-white'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-2 border-t border-white/10 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigate('/login');
                  }}
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white"
                >
                  {authSession ? authSession.name : t('signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigate('/app');
                  }}
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-saffron px-3 py-2 text-xs font-bold text-navy"
                >
                  {t('openWorkspace')}
                </button>
              </div>
              <PWAInstallButton variant="compact" className="w-full" />
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 min-w-0">{children}</main>

      <footer className="border-t border-slate-200 bg-surface pt-10 pb-24 md:pb-10 px-4 sm:px-6 text-xs text-muted dark:border-navy-soft dark:bg-navy-deep dark:text-[#9FB2C2]">
        <div className="mx-auto max-w-[1200px] grid gap-8 md:grid-cols-12 items-start">
          <div className="md:col-span-5 space-y-2">
            <p className="font-display text-base font-bold text-navy dark:text-[#F1F6F7]">
              {t('brandName')}
            </p>
            <p className="text-teal dark:text-teal-light font-semibold">{t('tagline')}</p>
            <p className="leading-relaxed">
              Free study workspace for Sindh Board Matric students (Class 9 &amp; 10), covering BISE Hyderabad and BSEK Karachi exam patterns.
            </p>
          </div>

          <div className="md:col-span-4 grid grid-cols-2 gap-1.5">
            <Link to="/classes/9" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-navy dark:hover:text-white">Class 9 Syllabus</Link>
            <Link to="/classes/10" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-navy dark:hover:text-white">Class 10 Syllabus</Link>
            <Link to="/subjects" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-navy dark:hover:text-white">{t('navSubjects')}</Link>
            <Link to="/past-papers" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-navy dark:hover:text-white">{t('pastPapers')}</Link>
            <Link to="/ai-assistant" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-navy dark:hover:text-white">{t('navAiInfo')}</Link>
            <Link to="/contact" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-navy dark:hover:text-white">{t('navContact')}</Link>
            <Link to="/login" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-navy dark:hover:text-white">{t('signIn')}</Link>
            <Link to="/register" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-navy dark:hover:text-white">{t('register')}</Link>
          </div>

          <div className="md:col-span-3 flex flex-wrap items-center md:justify-end gap-2">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-navy-soft px-3 py-2 sm:py-1.5 font-semibold text-navy dark:text-[#F1F6F7] hover:bg-canvas dark:hover:bg-navy whitespace-nowrap"
            >
              <Languages className="h-3.5 w-3.5 text-teal dark:text-teal-light" />
              <span>{t('languageLabel')}</span>
            </button>
            <button
              type="button"
              onClick={toggleLiteMode}
              aria-pressed={liteMode}
              className={`inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg border px-3 py-2 sm:py-1.5 font-semibold whitespace-nowrap ${
                liteMode
                  ? 'border-saffron bg-saffron text-navy'
                  : 'border-slate-200 dark:border-navy-soft text-navy dark:text-[#F1F6F7] hover:bg-canvas dark:hover:bg-navy'
              }`}
            >
              <ImageOff className="h-3.5 w-3.5" />
              <span>{liteMode ? 'Lite: On' : 'Lite mode'}</span>
            </button>
          </div>
        </div>
        <div className="mx-auto max-w-[1200px] mt-8 pt-4 border-t border-slate-200 dark:border-navy-soft flex flex-wrap items-center justify-between gap-3">
          <p>© {new Date().getFullYear()} EduBridge Pakistan — Free for Sindh Board Class 9 &amp; 10 students.</p>
          <Link to="/admin" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-navy dark:hover:text-white">
            {t('adminConsole')}
          </Link>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 items-center border-t border-navy-soft bg-navy/98 backdrop-blur px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden no-print"
        aria-label="Mobile public navigation"
      >
        {mobileBottomLinks.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 min-h-[48px] min-w-[44px] px-1 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                  isActive
                    ? 'bg-saffron text-navy font-bold'
                    : 'text-white/80 hover:text-white'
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
  );
};
