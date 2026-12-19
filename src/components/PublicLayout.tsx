import React, { useState } from 'react';
import { FileText, GraduationCap, Home, Languages, LayoutDashboard, Menu, Moon, Sparkles, Sun, X } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useEdu } from '../context/EduContext';
import { PWAInstallButton } from './PWAInstallButton';

export const PublicLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { t, language, setLanguage, darkMode, toggleDarkMode, authSession } = useEdu();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const navLinks = [
    { to: '/classes', label: t('navClasses') },
    { to: '/subjects', label: t('navSubjects') },
    { to: '/past-papers', label: t('pastPapers') },
    { to: '/ai-assistant', label: t('navAiInfo') },
    { to: '/about', label: t('navAbout') },
  ];

  const mobileBottomLinks = [
    { to: '/', label: t('navShortHome'), icon: Home },
    { to: '/subjects', label: t('navShortSubjects'), icon: GraduationCap },
    { to: '/past-papers', label: t('navShortPapers'), icon: FileText },
    { to: '/ai-assistant', label: t('navShortAi'), icon: Sparkles },
    { to: '/app', label: t('navShortApp'), icon: LayoutDashboard },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] text-slate-900 dark:bg-[#07111F] dark:text-[#F8FAFC] transition-colors overflow-x-clip">
      {/* Top Bar Contract: Single-element Brand — 5 single-line nav links — 1 primary CTA */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-[#1E3554] dark:bg-[#07111F]/95">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 py-2 sm:py-3.5">
          <Link
            to="/"
            className="font-display text-base sm:text-lg font-extrabold tracking-tight text-slate-900 dark:text-[#F8FAFC] whitespace-nowrap shrink-0 truncate"
          >
            {t('brandName')}
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-[#A8B7CA]">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 transition-colors hover:underline underline-offset-4 ${
                    isActive
                      ? 'text-sky-700 font-semibold dark:text-[#28C7F7]'
                      : 'hover:text-slate-900 dark:hover:text-[#F8FAFC]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/app')}
              className="hidden sm:inline-flex min-h-[40px] items-center rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] transition-colors whitespace-nowrap shrink-0"
            >
              {t('openWorkspace')}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="md:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-slate-200 dark:border-[#1E3554] text-slate-700 dark:text-[#A8B7CA]"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-2">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-[#28C7F7] text-[#07111F] font-bold'
                      : 'text-slate-700 dark:text-[#A8B7CA] hover:bg-slate-100 dark:hover:bg-[#12243A]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="pt-2 border-t border-slate-200 dark:border-[#1E3554] space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigate('/login');
                  }}
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-slate-300 dark:border-[#1E3554] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-[#F8FAFC]"
                >
                  {authSession ? authSession.name : t('signIn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    navigate('/app');
                  }}
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-[#28C7F7] px-3 py-2 text-xs font-bold text-[#07111F]"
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

      <footer className="border-t border-slate-200 bg-white pt-10 pb-24 md:pb-10 px-4 sm:px-6 text-xs text-slate-600 dark:border-[#1E3554] dark:bg-[#0D1B2D] dark:text-[#A8B7CA]">
        <div className="mx-auto max-w-[1200px] grid gap-8 md:grid-cols-12 items-start">
          <div className="md:col-span-5 space-y-2">
            <p className="font-display text-base font-bold text-slate-900 dark:text-[#F8FAFC]">
              {t('brandName')}
            </p>
            <p className="text-sky-700 dark:text-[#28C7F7] font-semibold">{t('tagline')}</p>
            <p className="leading-relaxed">
              Dedicated Sindh Textbook Board (Class 9 & 10) academic platform built for BISE Hyderabad and BSEK Karachi matriculation preparation.
            </p>
          </div>

          <div className="md:col-span-4 grid grid-cols-2 gap-1.5">
            <Link to="/classes/9" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-slate-900 dark:hover:text-[#F8FAFC]">Class 9 Syllabus</Link>
            <Link to="/classes/10" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-slate-900 dark:hover:text-[#F8FAFC]">Class 10 Syllabus</Link>
            <Link to="/subjects" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-slate-900 dark:hover:text-[#F8FAFC]">{t('navSubjects')}</Link>
            <Link to="/past-papers" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-slate-900 dark:hover:text-[#F8FAFC]">{t('pastPapers')}</Link>
            <Link to="/ai-assistant" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-slate-900 dark:hover:text-[#F8FAFC]">{t('navAiInfo')}</Link>
            <Link to="/contact" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-slate-900 dark:hover:text-[#F8FAFC]">{t('navContact')}</Link>
            <Link to="/login" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-slate-900 dark:hover:text-[#F8FAFC]">{t('signIn')}</Link>
            <Link to="/register" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-slate-900 dark:hover:text-[#F8FAFC]">{t('register')}</Link>
          </div>

          <div className="md:col-span-3 flex flex-wrap items-center md:justify-end gap-2">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
              className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 sm:py-1.5 font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-[#12243A] whitespace-nowrap"
            >
              <Languages className="h-3.5 w-3.5 text-sky-600 dark:text-[#28C7F7]" />
              <span>{t('languageLabel')}</span>
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#1E3554] px-3 py-2 sm:py-1.5 font-semibold text-slate-700 dark:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-[#12243A] whitespace-nowrap"
              aria-label={darkMode ? t('lightMode') : t('darkMode')}
            >
              {darkMode ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-sky-700" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
        <div className="mx-auto max-w-[1200px] mt-8 pt-4 border-t border-slate-200 dark:border-[#1E3554] flex flex-wrap items-center justify-between gap-3">
          <p>© {new Date().getFullYear()} EduBridge Pakistan — Sindh Board Matric Class 9 & 10.</p>
          <Link to="/admin" className="inline-flex min-h-[44px] sm:min-h-0 items-center hover:text-slate-900 dark:hover:text-[#F8FAFC]">
            {t('adminConsole')}
          </Link>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 items-center border-t border-slate-200 bg-white/95 backdrop-blur px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden dark:border-[#1E3554] dark:bg-[#0D1B2D]/95 no-print"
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
  );
};
