import React, { useState } from 'react';
import { Cloud, KeyRound, Languages, Lock, LogOut, Moon, RefreshCw, Sun, UserCheck } from 'lucide-react';
import { useEdu } from '../../context/EduContext';
import type { BoardName, ClassLevel } from '../../types/edu';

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
    setAuthSession,
    signOut,
    syncFromCloud,
    syncStatus,
    pushNotification,
  } = useEdu();

  const [name, setName] = useState(profile.name);
  const [classLevel, setClassLevel] = useState<ClassLevel>(profile.classLevel);
  const [board, setBoard] = useState<BoardName>(profile.board);
  const [targetExamDate, setTargetExamDate] = useState(profile.targetExamDate);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(profile.dailyGoalMinutes);
  const [profileSaved, setProfileSaved] = useState(false);

  // Student Account Auth & Recovery
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'recover'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryPin, setRecoveryPin] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Signed-in Security Settings
  const [securityPanel, setSecurityPanel] = useState<'none' | 'password' | 'pin'>('none');
  const [currentPassword, setCurrentPassword] = useState('');
  const [securityInput, setSecurityInput] = useState('');
  const [securityFeedback, setSecurityFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [securityBusy, setSecurityBusy] = useState(false);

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

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (authMode === 'recover') {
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
          setAuthError(data.error || 'Unable to reset password.');
          setAuthLoading(false);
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
        pushNotification({
          title: 'Password Reset & Synced',
          message: `Password updated for ${data.user.email}. Your study workspace has been restored.`,
          category: 'system',
        });
        setPassword('');
        setRecoveryPin('');
        setNewPassword('');
        setAuthLoading(false);
        return;
      }

      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const bodyPayload =
        authMode === 'register'
          ? {
              email,
              password,
              name,
              classLevel,
              board,
              ...(recoveryPin.trim() ? { recoveryPin: recoveryPin.trim() } : {}),
            }
          : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'EduBridge',
        },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        setAuthLoading(false);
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
      if (authMode === 'login') {
        await syncFromCloud(data.token);
      }
      pushNotification({
        title: authMode === 'register' ? 'Account Created' : 'Signed In & Synced',
        message: `Connected as ${data.user.email}. Automatic session sync is active.`,
        category: 'system',
      });
      setPassword('');
      setRecoveryPin('');
    } catch {
      setAuthError('Unable to reach server for authentication.');
    }
    setAuthLoading(false);
  }

  async function handleSecurityUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!authSession) return;
    setSecurityBusy(true);
    setSecurityFeedback(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'EduBridge',
      };
      if (authSession.token) headers.Authorization = `Bearer ${authSession.token}`;

      const isPasswordChange = securityPanel === 'password';
      const endpoint = isPasswordChange ? '/api/auth/change-password' : '/api/auth/recovery-pin';
      const payload = isPasswordChange
        ? { currentPassword, newPassword: securityInput }
        : { currentPassword, recoveryPin: securityInput };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setSecurityFeedback({ type: 'err', text: data.error || 'Update failed.' });
        setSecurityBusy(false);
        return;
      }
      if (!isPasswordChange) {
        setAuthSession({ ...authSession, hasRecoveryPin: true });
      }
      setSecurityFeedback({
        type: 'ok',
        text: isPasswordChange ? 'Password updated successfully.' : 'Recovery PIN saved.',
      });
      setCurrentPassword('');
      setSecurityInput('');
    } catch {
      setSecurityFeedback({ type: 'err', text: 'Unable to reach server.' });
    }
    setSecurityBusy(false);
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

      {/* Account & Server Sync */}
      <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1E3554] dark:bg-[#12243A] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-[#28C7F7]" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Student Account & Sync
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-500 dark:text-[#A8B7CA]">
            {authSession
              ? syncStatus === 'syncing'
                ? 'Syncing...'
                : syncStatus === 'synced'
                ? 'Server Synced'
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
                Notes, saved papers, quiz results, and study tasks sync to your EduBridge server account and remain cached locally offline.
              </p>
              <p className="text-[11px] text-emerald-700/90 dark:text-emerald-300/90 pt-1">
                Recovery PIN: {authSession.hasRecoveryPin ? 'Configured' : 'Not set yet'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => syncFromCloud(authSession.token)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Sync Now</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSecurityPanel(securityPanel === 'password' ? 'none' : 'password');
                  setSecurityFeedback(null);
                  setSecurityInput('');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Change Password</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSecurityPanel(securityPanel === 'pin' ? 'none' : 'pin');
                  setSecurityFeedback(null);
                  setSecurityInput('');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{authSession.hasRecoveryPin ? 'Update Recovery PIN' : 'Set Recovery PIN'}</span>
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

            {securityPanel !== 'none' && (
              <form
                onSubmit={handleSecurityUpdate}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-3"
              >
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {securityPanel === 'password' ? 'Update Account Password' : 'Configure Account Recovery PIN'}
                </p>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Current Password</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">
                    {securityPanel === 'password' ? 'New Password (min 6 chars)' : 'Recovery PIN (min 4 chars)'}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={securityPanel === 'password' ? 6 : 4}
                    value={securityInput}
                    onChange={(e) => setSecurityInput(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                {securityFeedback && (
                  <p className={`text-xs font-medium ${securityFeedback.type === 'ok' ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {securityFeedback.text}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={securityBusy}
                  className="rounded-lg bg-[#28C7F7] px-4 py-1.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
                >
                  {securityBusy ? 'Saving...' : 'Save Security Setting'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <form onSubmit={handleAuth} className="space-y-3">
            <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`flex-1 rounded-md py-1.5 text-xs font-bold ${
                  authMode === 'login' ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]' : 'text-slate-500'
                }`}
              >
                {t('signIn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setAuthError('');
                }}
                className={`flex-1 rounded-md py-1.5 text-xs font-bold ${
                  authMode === 'register' ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]' : 'text-slate-500'
                }`}
              >
                {t('register')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('recover');
                  setAuthError('');
                }}
                className={`flex-1 rounded-md py-1.5 text-xs font-bold ${
                  authMode === 'recover' ? 'bg-white text-slate-900 shadow-sm dark:bg-[#28C7F7] dark:text-[#07111F]' : 'text-slate-500'
                }`}
              >
                Reset
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            {authMode !== 'recover' ? (
              <div>
                <label className="block text-xs font-medium mb-1">Password (min 6 characters)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium mb-1">Recovery PIN (min 4 characters)</label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={recoveryPin}
                    onChange={(e) => setRecoveryPin(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">New Password (min 6 characters)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </>
            )}

            {authMode === 'register' && (
              <div>
                <label className="block text-xs font-medium mb-1">
                  Recovery PIN <span className="text-slate-400">(optional, min 4 chars)</span>
                </label>
                <input
                  type="password"
                  minLength={4}
                  value={recoveryPin}
                  onChange={(e) => setRecoveryPin(e.target.value)}
                  placeholder="Used for password reset"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            )}

            {authError && <p className="text-xs text-rose-500">{authError}</p>}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-lg bg-[#28C7F7] py-2.5 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-60"
            >
              {authLoading
                ? 'Processing...'
                : authMode === 'login'
                ? t('signIn')
                : authMode === 'register'
                ? t('register')
                : 'Reset Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
