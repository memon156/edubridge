import type { ClassLevel, StudentNote, SubjectId } from '../types/edu';
import { CHAPTERS, MCQ_BANK, SOLVED_QA } from './curriculum';

export type AnswerStyle = 'simple' | 'short' | 'long' | 'mcq' | 'step-by-step';

export function runOfflineTutor(params: {
  query: string;
  classLevel: ClassLevel;
  subject: SubjectId;
  style: AnswerStyle;
  notes?: StudentNote[];
}): string {
  const q = params.query.trim().toLowerCase();
  const tokens = q.split(/\s+/).filter((w) => w.length >= 3);

  const matchingNotes = (params.notes || []).filter((n) => {
    const hay = `${n.title} ${n.chapter} ${n.content}`.toLowerCase();
    return tokens.some((t) => hay.includes(t));
  });

  const matchingQa = SOLVED_QA.filter((item) => {
    if (item.subject !== params.subject && tokens.length > 0) return false;
    const hay = `${item.question} ${item.answer} ${item.chapterTitle}`.toLowerCase();
    return tokens.length === 0 || tokens.some((t) => hay.includes(t));
  });

  const matchingMcq = MCQ_BANK.filter((m) => {
    if (m.subject !== params.subject && tokens.length > 0) return false;
    const hay = `${m.question} ${m.topic} ${m.explanation} ${m.chapterTitle}`.toLowerCase();
    return tokens.length === 0 || tokens.some((t) => hay.includes(t));
  });

  const parts: string[] = [];

  if (matchingNotes.length > 0) {
    const top = matchingNotes[0];
    parts.push(`### From Your Notes: ${top.title}\n${top.content.slice(0, 500)}`);
  }

  if (matchingQa.length > 0) {
    const top = matchingQa[0];
    parts.push(`### ${top.chapterTitle} — Solved Q&A (${top.marks} Marks)\n**Q:** ${top.question}\n\n**A:** ${top.answer}`);
  } else if (matchingMcq.length > 0) {
    const top = matchingMcq[0];
    parts.push(
      `### ${top.chapterTitle} — Key Concept\n**Q:** ${top.question}\n\n**Correct Answer:** ${top.options[top.correctIndex]}\n\n**Explanation:** ${top.explanation}`
    );
  } else {
    const ch = CHAPTERS.find((c) => c.classLevel === params.classLevel && c.subject === params.subject);
    parts.push(
      `No exact offline match was found for "${params.query}".${
        ch ? ` Try reviewing **Chapter ${ch.number}: ${ch.title}** — ${ch.summary}` : ' Reconnect to ask the live AI Tutor.'
      }`
    );
  }

  if (params.style === 'step-by-step') {
    parts.push('\n*Tip: For numericals, write Given → Required → Formula → Substitution → Answer with SI units.*');
  }

  return parts.join('\n\n');
}
