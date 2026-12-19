import React, { useState } from 'react';
import { CheckCircle2, Cloud, LogIn, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout';
import { useEdu } from '../context/EduContext';

export const AuthPage: React.FC<{ mode: 'login' | 'register' }> = ({ mode }) => {
  const { t, authSession, signInWithGoogleAccount, signOut } = useEdu();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleGoogleAuth() {
    setLoading(true);
    setError('');
    try {
      await signInWithGoogleAccount();
      navigate('/app');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In was cancelled or blocked.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 sm:px-6 py-10 sm:py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-7 dark:border-[#1E3554] dark:bg-[#12243A] space-y-5 shadow-lg">
          {authSession ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#22C55E]/15 text-[#22C55E]">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                  Signed In as {authSession.name}
                </h1>
                <p className="text-xs text-slate-600 dark:text-[#A8B7CA]">{authSession.email}</p>
              </div>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => navigate('/app')}
                  className="w-full rounded-lg bg-[#28C7F7] py-2.5 text-sm font-bold text-[#07111F] hover:bg-[#38BDF8] transition-colors"
                >
                  Open Student Workspace
                </button>
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1E3554] py-2 text-xs font-semibold text-slate-700 dark:text-[#A8B7CA] hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
                >
                  {t('signOut')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-[#28C7F7]">
                  <Cloud className="h-4 w-4" />
                  <span>Cloud Sync &amp; Workspace Backup</span>
                </div>
                <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                  {mode === 'login' ? t('signIn') : t('register')}
                </h1>
                <p className="text-xs text-slate-600 dark:text-[#A8B7CA] leading-relaxed">
                  Connect your verified Google account to sync your Sindh Board notes, study tasks, quiz history, and AI tutor chats across devices.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-2 text-xs text-slate-600 dark:text-[#A8B7CA]">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#22C55E] mt-0.5" />
                  <span>Your private notes, planner tasks, and quiz analytics are protected per student account and remain available offline via local cache.</span>
                </div>
              </div>

              {error && <p className="text-xs text-[#EF4444] font-medium">{error}</p>}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleAuth}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#28C7F7] py-2.5 text-sm font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60 transition-colors"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{loading ? 'Connecting Google Account...' : 'Continue with Google'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/app')}
                  className="w-full rounded-lg border border-slate-200 dark:border-[#1E3554] py-2.5 text-xs font-semibold text-slate-700 dark:text-[#A8B7CA] hover:bg-slate-50 dark:hover:bg-[#0D1B2D]"
                >
                  Continue in Local Offline Study Mode
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </PublicLayout>
  );
};
