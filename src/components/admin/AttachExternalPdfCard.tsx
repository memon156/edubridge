import React, { useState } from 'react';
import { CheckCircle2, Link2, Loader2 } from 'lucide-react';
import { useEdu } from '../../context/EduContext';
import type { BoardName, ClassLevel, MediumLanguage, SubjectId } from '../../types/edu';
import { validateExternalPdfUrl } from '../../utils/firebaseStoragePdf';

interface AttachExternalPdfCardProps {
  onFlash?: (msg: string) => void;
  onError?: (msg: string) => void;
}

export const AttachExternalPdfCard: React.FC<AttachExternalPdfCardProps> = ({ onFlash, onError }) => {
  const { t, allSubjects, authSession, isOnline, refreshDynamicContent } = useEdu();
  const [kind, setKind] = useState<'paper' | 'textbook'>('paper');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [classLevel, setClassLevel] = useState<ClassLevel>('9');
  const [subject, setSubject] = useState<SubjectId>('biology');
  const [language, setLanguage] = useState<MediumLanguage>('English');
  const [board, setBoard] = useState<BoardName>('BISE Hyderabad');
  const [year, setYear] = useState('2024');
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg('');
    setOkMsg('');

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrMsg('Title is required.');
      return;
    }
    const checked = validateExternalPdfUrl(url);
    if (!checked.valid || !checked.normalizedUrl) {
      setErrMsg(checked.error || 'Enter a valid http:// or https:// URL.');
      return;
    }
    if (!isOnline) {
      setErrMsg('You are offline. Reconnect to save an external PDF link.');
      return;
    }

    setSaving(true);
    try {
      const endpoint = kind === 'paper' ? '/api/papers/upload' : '/api/admin/textbooks';
      const body =
        kind === 'paper'
          ? {
              title: cleanTitle,
              classLevel,
              subject,
              board,
              year: Number.parseInt(year, 10) || 2024,
              language,
              url: checked.normalizedUrl,
              examType: 'Practice Paper',
              verificationStatus: 'independent-archive',
            }
          : {
              title: cleanTitle,
              classLevel,
              subject,
              language,
              edition: 'External PDF Link',
              url: checked.normalizedUrl,
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        const msg = data.error || `Failed to save external link (HTTP ${res.status}).`;
        setErrMsg(msg);
        onError?.(msg);
        return;
      }

      setTitle('');
      setUrl('');
      setOkMsg(`Saved external PDF link "${cleanTitle}".`);
      onFlash?.(`Saved external PDF link "${cleanTitle}".`);
      await refreshDynamicContent();
    } catch {
      const msg = 'Network error while saving external PDF link.';
      setErrMsg(msg);
      onError?.(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#1E3554] dark:bg-[#0D1B2D] space-y-3"
    >
      <div>
        <h4 className="font-display text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
          <Link2 className="h-4 w-4 text-[#28C7F7]" />
          <span>{t('attachExternalPdfTitle')}</span>
        </h4>
        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#A8B7CA]">
          {t('attachExternalPdfSubtitle')}
        </p>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as 'paper' | 'textbook')}
          className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-[#1E3554] dark:bg-[#12243A]"
        >
          <option value="paper">Past Paper</option>
          <option value="textbook">Textbook</option>
        </select>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Resource title"
          className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-[#1E3554] dark:bg-[#12243A]"
        />
        <select
          value={classLevel}
          onChange={(e) => setClassLevel(e.target.value as ClassLevel)}
          className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-[#1E3554] dark:bg-[#12243A]"
        >
          <option value="9">Class 9</option>
          <option value="10">Class 10</option>
        </select>
        <select
          value={subject}
          onChange={(e) => setSubject(e.target.value as SubjectId)}
          className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-[#1E3554] dark:bg-[#12243A]"
        >
          {allSubjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.org/file.pdf"
          className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 sm:col-span-2 dark:border-[#1E3554] dark:bg-[#12243A]"
        />
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value as MediumLanguage)}
          className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-[#1E3554] dark:bg-[#12243A]"
        >
          <option value="English">English</option>
          <option value="Urdu">Urdu</option>
          <option value="Sindhi">Sindhi</option>
        </select>
        {kind === 'paper' ? (
          <div className="flex gap-2">
            <select
              value={board}
              onChange={(e) => setBoard(e.target.value as BoardName)}
              className="min-w-0 flex-1 min-h-[44px] rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-[#1E3554] dark:bg-[#12243A]"
            >
              <option value="BISE Hyderabad">BISE Hyderabad</option>
              <option value="BSEK Karachi">BSEK Karachi</option>
              <option value="BISE Sukkur">BISE Sukkur</option>
              <option value="BISE Larkana">BISE Larkana</option>
            </select>
            <input
              type="number"
              min={2000}
              max={2035}
              value={year}
              onChange={(e) => setYear(e.target.value)}
              aria-label="Year"
              className="w-20 min-h-[44px] rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-[#1E3554] dark:bg-[#12243A]"
            />
          </div>
        ) : (
          <div className="hidden lg:block" />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs">
          {errMsg && <span className="font-semibold text-rose-600 dark:text-rose-400">{errMsg}</span>}
          {okMsg && (
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{okMsg}</span>
            </span>
          )}
        </div>
        <button
          type="submit"
          disabled={saving || !isOnline}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#28C7F7] px-4 py-2 text-xs font-bold text-[#07111F] hover:bg-[#38BDF8] disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          <span>{t('attachExternalPdfBtn')}</span>
        </button>
      </div>
    </form>
  );
};
