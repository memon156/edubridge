import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, KeyRound, Lock, Mail, User } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PublicLayout } from '../components/PublicLayout';
import { useEdu } from '../context/EduContext';

export const AuthPage: React.FC<{ mode: 'login' | 'register' }> = ({ mode }) => {
  const { t, profile, authSession, signOut, setAuthSession, syncFromCloud } = useEdu();
  const navigate = useNavigate();

  const [name, setName] = useState(profile.name || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryPin, setRecoveryPin] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [recoverMode, setRecoverMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      if (mode === 'login' && recoverMode) {
        const res = await fetch('/api/auth/recover-password', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'EduBridge',
          },
          body: JSON.stringify({ email, recoveryPin, newPassword }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || 'Unable to reset password.');
          setLoading(false);
          return;
        }
        setAuthSession({
          token: data.token,
          userId: data.user.id,
          email: data.user.email,
          name: data.user.name,
          role: data.user.role,
          hasRecoveryPin: Boolean(data.user.hasRecoveryPin),
        });
        await syncFromCloud(data.token);
        setSuccessMsg('Password updated and session restored.');
        setLoading(false);
        navigate('/app');
        return;
      }

      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : {
              email,
              password,
              name: name.trim() || 'Student',
              classLevel: profile.classLevel,
              board: profile.board,
              ...(recoveryPin.trim() ? { recoveryPin: recoveryPin.trim() } : {}),
            };
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'EduBridge',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        setLoading(false);
        return;
      }
      setAuthSession({
        token: data.token,
        userId: data.user.id,
        email: data.user.email,
        name: data.user.name,
        role: data.user.role,
        hasRecoveryPin: Boolean(data.user.hasRecoveryPin),
      });
      if (mode === 'login') {
        await syncFromCloud(data.token);
      }
      navigate('/app');
    } catch {
      setError('Unable to reach server.');
    }
    setLoading(false);
  }

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-6 py-16">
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
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-[#F8FAFC]">
                  {mode === 'login'
                    ? recoverMode
                      ? 'Reset Password'
                      : t('signIn')
                    : t('register')}
                </h1>
                <p className="text-xs text-slate-600 dark:text-[#A8B7CA]">
                  {mode === 'login'
                    ? recoverMode
                      ? 'Enter your account email, Recovery PIN, and a new password.'
                      : 'Access your saved notes, past papers, quiz history, and study planner.'
                    : 'Create your EduBridge Pakistan student account for BISE Hyderabad & BSEK Karachi prep.'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium mb-1">Full Name</label>
                    <div className="relative">
                      <User className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Student Name"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium mb-1">Email Address</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@example.com"
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                    />
                  </div>
                </div>

                {!(mode === 'login' && recoverMode) ? (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium">Password (min 6 characters)</label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRecoverMode(true);
                            setError('');
                            setSuccessMsg('');
                          }}
                          className="text-xs font-semibold text-sky-700 dark:text-[#28C7F7] hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-medium mb-1">Recovery PIN (min 4 characters)</label>
                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="password"
                          required
                          minLength={4}
                          value={recoveryPin}
                          onChange={(e) => setRecoveryPin(e.target.value)}
                          placeholder="Enter your recovery PIN"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">New Password (min 6 characters)</label>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                        />
                      </div>
                    </div>
                  </>
                )}

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium mb-1">
                      Recovery PIN <span className="text-slate-400">(optional, min 4 chars for password reset)</span>
                    </label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      <input
                        type="password"
                        minLength={4}
                        value={recoveryPin}
                        onChange={(e) => setRecoveryPin(e.target.value)}
                        placeholder="e.g., 4829 or memorable code"
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 ps-9 pe-3 py-2 text-sm dark:border-[#1E3554] dark:bg-[#0D1B2D]"
                      />
                    </div>
                  </div>
                )}

                {error && <p className="text-xs text-[#EF4444] font-medium">{error}</p>}
                {successMsg && <p className="text-xs text-[#22C55E] font-medium">{successMsg}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-[#28C7F7] py-2.5 text-sm font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60 transition-colors"
                >
                  {loading
                    ? 'Processing...'
                    : mode === 'login'
                    ? recoverMode
                      ? 'Reset Password & Sign In'
                      : t('signIn')
                    : t('register')}
                </button>

                {mode === 'login' && recoverMode && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecoverMode(false);
                      setError('');
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-[#A8B7CA] hover:text-slate-900 dark:hover:text-white pt-1"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back to Sign In</span>
                  </button>
                )}
              </form>

              <div className="border-t border-slate-200 dark:border-[#1E3554] pt-4 text-center text-xs text-slate-600 dark:text-[#A8B7CA]">
                {mode === 'login' ? (
                  <span>
                    New student?{' '}
                    <Link to="/register" className="font-semibold text-sky-700 dark:text-[#28C7F7] hover:underline">
                      {t('register')}
                    </Link>
                  </span>
                ) : (
                  <span>
                    Already registered?{' '}
                    <Link to="/login" className="font-semibold text-sky-700 dark:text-[#28C7F7] hover:underline">
                      {t('signIn')}
                    </Link>
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </PublicLayout>
  );
};
