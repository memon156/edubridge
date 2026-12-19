import React, { useEffect, useState } from 'react';
import { Cloud, Database, HardDriveDownload, Languages, LogIn, LogOut, Moon, RefreshCw, Shield, ShieldCheck, Sun, Trash2, UserCheck, Wifi } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useEdu } from '../../context/EduContext';
import type { BoardName, ClassLevel } from '../../types/edu';
import {
  clearAllOfflineCachedPdfs,
  listOfflineCachedPdfs,
  removePdfFromOfflineCache,
  type CachedPdfEntry,
} from '../../utils/offlineCache';
import { PWAInstallButton } from '../../components/PWAInstallButton';

export const ProfileSettingsPage: React.FC = () => {
  const {
    t,
    profile,
    updateProfile,
    language,
    setLanguage,
    darkMode,
    toggleDarkMode,
    authSession,
    signInWithGoogleAccount,
    signOut,
    syncFromCloud,
    syncStatus,
    pushNotification,
    lowBandwidth,
    setLowBandwidth,
  } = useEdu();
  const navigate = useNavigate();

  const [name, setName] = useState(profile.name);
  const [classLevel, setClassLevel] = useState<ClassLevel>(profile.classLevel);
  const [board, setBoard] = useState<BoardName>(profile.board);
  const [targetExamDate, setTargetExamDate] = useState(profile.targetExamDate);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(profile.dailyGoalMinutes);
  const [profileSaved, setProfileSaved] = useState(false);

  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [cachedPdfs, setCachedPdfs] = useState<CachedPdfEntry[]>([]);

  async function refreshCachedList() {
    const entries = await listOfflineCachedPdfs();
    setCachedPdfs(entries);
  }

  useEffect(() => {
    void refreshCachedList();
  }, []);

  function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    updateProfile({
      name: name.trim() || 'Student',
      classLevel,
      board,
      targetExamDate,
      dailyGoalMinutes: Math.max(15, Number(dailyGoalMinutes) || 60),
    });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2000);
  }

  async function handleGoogleSignIn() {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithGoogleAccount();
      pushNotification({
        title: 'Signed In & Synced',
        message: 'Connected with Google. Your workspace notes, tasks, and quiz history sync automatically.',
        category: 'system',
      });
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in with Google right now.');
    } finally {
      setAuthLoading(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Student Profile Preferences */}
      <form
        onSubmit={saveProfile}
        className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4"
      >
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">{t('profile')}</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium mb-1">Student Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Class Level</label>
            <select
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value as ClassLevel)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="9">Class 9 (Matric Part I)</option>
              <option value="10">Class 10 (Matric Part II)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Examination Board</label>
            <select
              value={board}
              onChange={(e) => setBoard(e.target.value as BoardName)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="BISE Hyderabad">BISE Hyderabad</option>
              <option value="BSEK Karachi">BSEK Karachi</option>
              <option value="Sindh Textbook Board">Sindh Textbook Board</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Target Board Exam Date</label>
            <input
              type="date"
              value={targetExamDate}
              onChange={(e) => setTargetExamDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Daily Study Goal (minutes)</label>
            <input
              type="number"
              min={15}
              max={360}
              value={dailyGoalMinutes}
              onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
          >
            <Languages className="h-4 w-4 text-blue-600" />
            <span>Language: {language === 'en' ? 'English (Switch to اردو)' : 'اردو (Switch to English)'}</span>
          </button>

          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            <span>{darkMode ? t('lightMode') : t('darkMode')}</span>
          </button>
        </div>

        <div className="flex items-center justify-between pt-2">
          {profileSaved && <span className="text-xs font-semibold text-emerald-600">Profile saved.</span>}
          <button
            type="submit"
            className="ms-auto rounded-lg bg-[#28C7F7] px-5 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8]"
          >
            {t('saveChanges')}
          </button>
        </div>
      </form>

      {/* Account & Cloud Sync */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-[#28C7F7]" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Student Account &amp; Cloud Sync
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-[#A8B7CA]">
            {authSession
              ? syncStatus === 'syncing'
                ? 'Syncing...'
                : syncStatus === 'synced'
                ? 'Cloud Synced'
                : 'Local Offline Cache'
              : 'Local Offline Cache'}
          </span>
        </div>

        {authSession ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/70 p-4 dark:bg-emerald-950/30 space-y-1">
              <p className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                <UserCheck className="h-4 w-4" />
                <span>Signed in as {authSession.email}</span>
              </p>
              <p className="text-xs text-emerald-700 dark:text-emerald-200">
                Notes, saved papers, quiz results, study planner tasks, and AI tutor threads sync automatically to cloud storage and remain cached offline.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => syncFromCloud()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Sync Now</span>
              </button>
              <button
                type="button"
                onClick={() => signOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('signOut')}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-2 text-xs text-slate-600 dark:text-[#A8B7CA]">
              <p className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#28C7F7]" />
                <span>Sync across mobile and desktop</span>
              </p>
              <p className="leading-relaxed">
                You can study right away offline, or sign in with Google to back up your notes, completed chapters, and quiz analytics to the cloud.
              </p>
            </div>

            {authError && <p className="text-xs text-rose-500">{authError}</p>}

            <button
              type="button"
              disabled={authLoading}
              onClick={handleGoogleSignIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#28C7F7] py-2.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              <span>{authLoading ? 'Connecting Google Account...' : 'Sign In with Google'}</span>
            </button>
          </div>
        )}

        <div className="border-t border-slate-100 dark:border-[#1E3554] pt-3 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-[#A8B7CA]">Administrator &amp; PDF library access</span>
          <button
            type="button"
            onClick={() => navigate('/app/admin')}
            className="inline-flex items-center gap-1.5 font-semibold text-sky-700 hover:underline dark:text-[#28C7F7] whitespace-nowrap"
          >
            <Shield className="h-3.5 w-3.5" />
            <span>{authSession?.role === 'admin' ? 'Open Admin Console' : 'Staff Admin Portal'}</span>
          </button>
        </div>
      </div>

      {/* Install Mobile App (PWA) */}
      <div className="lg:col-span-12 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#1E3554] dark:bg-[#12243A]">
        <PWAInstallButton variant="card" />
      </div>

      {/* Low-Bandwidth Delivery & Offline PDF Cache Manager */}
      <div className="lg:col-span-12 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <HardDriveDownload className="h-5 w-5 text-[#28C7F7] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {t('lowBandwidthTitle')} &amp; {t('savedOffline')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-[#A8B7CA]">
                {t('lowBandwidthDesc')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLowBandwidth(!lowBandwidth)}
              className={`inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                lowBandwidth
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Wifi className="h-3.5 w-3.5" />
              <span>{lowBandwidth ? t('lowBandwidthOn') : t('lowBandwidthOff')}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/app/saved-offline')}
              className="inline-flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-700 dark:text-[#28C7F7]"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{t('savedOffline')}</span>
            </button>

            {cachedPdfs.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await clearAllOfflineCachedPdfs();
                  await refreshCachedList();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All ({cachedPdfs.length})</span>
              </button>
            )}
          </div>
        </div>

        {cachedPdfs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500 dark:text-[#A8B7CA] flex items-center gap-2">
            <Database className="h-4 w-4 shrink-0" />
            <span>No PDFs saved in offline browser cache yet. Click &quot;Save Offline&quot; on any PDF in Textbooks Library or Past Papers.</span>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {cachedPdfs.map((item) => (
              <div
                key={item.url}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1B2D] p-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {decodeURIComponent(item.url.split('/').pop() || item.url)}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500">
                    {(item.sizeBytes / (1024 * 1024)).toFixed(2)} MB · Cached Offline
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await removePdfFromOfflineCache(item.url);
                    await refreshCachedList();
                  }}
                  aria-label="Remove cached PDF"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/10 shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
