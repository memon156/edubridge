import { Router } from 'express';
import { GEMINI_FALLBACK_MODEL, GEMINI_MODEL } from '../config/env';
import { rateLimitAi } from '../middleware/rateLimit';
import {
  extractInteractionText,
  formatBilingualGeminiError,
  generateWithFallback,
  getGeminiClient,
  getPreferredPrimaryModel,
  isFallbackWorthyError,
  markPrimaryModelCooldown,
  withExponentialBackoff,
} from '../services/gemini';
import { logSystemError, mutateStore } from '../services/store';
import { logger } from '../utils/logger';
import { clampInt } from '../utils/validation';

export const aiRouter = Router();

const AI_UNAVAILABLE_BILINGUAL =
  'AI Tutor service is temporarily unavailable. Please try again later or study with offline curriculum notes. / اے آئی ٹیوٹر سروس فی الحال دستیاب نہیں ہے۔ براہِ کرم بعد میں دوبارہ کوشش کریں یا آف لائن نوٹس پڑھیں۔';

aiRouter.post('/api/ai/tutor', rateLimitAi, async (req, res) => {
  const {
    prompt,
    classLevel,
    subject,
    style,
    subMode,
    hintMode,
    language,
    history,
    contextNotes,
    imageBase64,
    imageMimeType,
    stream,
  } = req.body || {};

  const hasImage = typeof imageBase64 === 'string' && imageBase64.trim().length > 0;
  const effectivePrompt =
    typeof prompt === 'string' && prompt.trim()
      ? prompt.trim()
      : hasImage
      ? 'Carefully inspect this attached image (question, handwritten problem, or diagram) and explain or solve it step by step according to Sindh Board (Class 9 & 10) exam standards.'
      : '';

  if (!effectivePrompt) {
    res.status(400).json({ error: 'Please type a question or attach an image before sending.' });
    return;
  }
  if (effectivePrompt.length > 6000) {
    res.status(400).json({ error: 'Your question exceeds the 6,000-character limit. Please shorten it slightly.' });
    return;
  }

  let validImagePart: { inlineData: { mimeType: string; data: string } } | null = null;
  if (hasImage) {
    const normalizedMime =
      String(imageMimeType || '').toLowerCase() === 'image/jpg' ? 'image/jpeg' : String(imageMimeType || '');
    const allowedMimes = ['image/png', 'image/jpeg', 'image/webp'];
    const mime = allowedMimes.includes(normalizedMime) ? normalizedMime : 'image/png';
    const cleaned = String(imageBase64).replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
    if (cleaned.length > 5_600_000) {
      res.status(400).json({ error: 'Attached image must be 4 MB or smaller.' });
      return;
    }
    validImagePart = { inlineData: { mimeType: mime, data: cleaned } };
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      aiUnconfigured: true,
      error: AI_UNAVAILABLE_BILINGUAL,
    });
    return;
  }

  const subjectLabel = String(subject || 'general-knowledge').slice(0, 40);
  const levelLabel =
    classLevel === '10'
      ? 'Class 10 (Matric Part II)'
      : classLevel === 'general'
      ? 'General / Open Study'
      : 'Class 9 (Matric Part I)';
  const styleLabel = String(style || 'auto').slice(0, 32);
  const activeSubMode = String(subMode || '').slice(0, 32);
  const effectiveLang =
    styleLabel === 'urdu' || subjectLabel === 'urdu'
      ? 'ur'
      : subjectLabel === 'sindhi'
      ? 'sd'
      : styleLabel === 'roman-urdu'
      ? 'roman-ur'
      : language;
  const langInstruction =
    effectiveLang === 'ur'
      ? 'Respond primarily in clean, respectful academic Urdu script (اردو) with key English scientific/board terms in parentheses.'
      : effectiveLang === 'sd'
      ? 'Respond in clean, accurate Sindhi script (سنڌي) when answering Sindhi subject questions (or include clear English explanation if asked), keeping literary/grammar terms authentic.'
      : effectiveLang === 'roman-ur'
      ? 'Respond in clear, natural Roman Urdu blended with accurate English scientific terminology.'
      : 'Match the user’s language automatically (English, Urdu script, Sindhi script, Roman Urdu, or bilingual). Keep Urdu/Sindhi script clean and properly punctuated.';

  const modeGuidance: Record<string, string> = {
    simple: 'Mode = Simple Explanation: Use plain language and everyday analogies. Keep it concise.',
    detailed: 'Mode = Detailed Explanation: Provide full conceptual depth, mechanisms, formulas, and examples.',
    'board-exam':
      'Mode = Board Exam Answer (BISE Hyderabad / BSEK Karachi): Structure with Definition, Core Principle/Mechanism, Equations/Diagram points, and Key Takeaways.',
    short:
      'Mode = Short Answer (Section B, 3–4 marks): Keep crisp, direct, bulleted or 4–6 sentences hitting exact marking keywords.',
    long:
      'Mode = Long Answer (Section C, 6–12 marks): Provide sectioned headings, balanced equations or derivations, sub-points, and labeled diagram instructions.',
    mcq:
      'Mode = MCQ Practice: Generate clean Sindh Board MCQs with options A–D and place a concise Answer Key + why each correct/wrong option works.',
    numerical:
      'Mode = Step-by-Step Numerical / Derivation: Strictly format with 1. Given Data, 2. Required, 3. Formula / Equation, 4. Substitution, 5. Calculation, 6. Final Answer with exact SI units.',
    'step-by-step':
      'Mode = Step-by-Step Numerical / Proof: Show logical sequential steps and derivations with exact SI units.',
    differences:
      'Mode = Comparison / Differences Table: Present side-by-side differences in a clean 2-column (or 3-column with Basis) Markdown table with precise exam points and 1 example per side.',
    equations:
      'Mode = Chemical Equations & Molar Mass: Balance chemical equations step-by-step showing atom counts on LHS/RHS, compute formula/molecular mass (a.m.u.), or solve mole / Avogadro (Nₐ = 6.02 × 10²³) problems cleanly.',
    definitions:
      'Mode = Definitions & Fill-in-the-Blanks: Give exact 1–2 sentence textbook definitions, scientific names/SI units, or clean practice items with a short Answer Key.',
    'exam-prep':
      'Mode = Most Important Board Questions: Provide high-yield BISE/BSEK Section A (MCQs), Section B (Short Qs / Differences), and Section C (Long Qs / Numericals / Derivations) concisely with model answers.',
    'check-answer':
      'Mode = Student Answer Checker: Carefully evaluate the student’s attempt, award partial step/concept credit clearly as "Estimated Practice Score", explain exact mistakes kindly, and show a clean corrected version.',
    'grammar-translate':
      'Mode = Language Grammar & Translation Helper: Explain English/Urdu/Sindhi grammar rules (tenses, active/passive, direct/indirect narration, idioms, تشبیہ و استعارہ, واحد جمع, مذکر مؤنث) with clear before/after examples and accurate meaning-preserving translations.',
    'why-right-wrong':
      'Mode = Option Diagnostic: Explain clearly why the correct option is right using textbook principles and briefly explain why each distractor option is incorrect.',
    urdu: 'Mode = Urdu Explanation: Write clear, accurate academic Urdu (اردو) with key English scientific terms retained in parentheses.',
    'roman-urdu':
      'Mode = Roman Urdu Explanation: Explain clearly in everyday Roman Urdu with accurate English scientific terms.',
    auto: 'Mode = Smart Auto-Adapt: Detect whether the student asks for MCQs, short/long Qs, comparison table, equation balancing, numerical, derivation, grammar, translation, answer check, or general knowledge and format accordingly.',
  };

  const hintInstruction = hintMode
    ? [
        'HINT-FIRST MODE IS ACTIVE:',
        '- Do NOT spoil the final numerical answer, MCQ option letter, or full essay immediately unless the user explicitly asks to reveal the full solution.',
        '- Instead provide: (1) The core textbook concept/rule needed, (2) Step 1 setup (e.g., Given Data + Formula, or Grammar transformation rule, or Outline thesis), and (3) One guiding question prompting the student to compute or write the next step.',
        '- End briefly inviting them to reply with their attempt or ask for the full step-by-step reveal.',
      ].join('\n')
    : '';

  const systemInstruction = [
    'You are the EduBridge Pakistan AI Study Assistant, a warm, knowledgeable human-like Pakistani tutor specializing in Sindh Textbook Board (STBB), BISE Hyderabad, and BSEK Karachi Class 9 and Class 10 curricula (Sciences, Mathematics, Computer Science, English, Urdu, Sindhi, Islamiat, Pakistan Studies) while also helping with general educational and programming questions.',
    `Active Student Selector Context: Level=${levelLabel}, Subject=${subjectLabel}, Requested Style=${styleLabel}${activeSubMode ? `, SubMode=${activeSubMode}` : ''}.`,
    modeGuidance[activeSubMode] || modeGuidance[styleLabel] || modeGuidance.auto,
    hintInstruction,
    `Language Rule: ${langInstruction}`,
    'Human-Like Tone & Natural Readability Rules:',
    '- Write like a friendly, encouraging Pakistani board teacher talking directly to a student—natural, structured, and easy to read.',
    '- NEVER output raw LaTeX/TeX code or computer-like markup such as $...$, $$...$$, \\(...\\), \\[...\\], \\text{...}, \\frac{...}{...}, \\rightarrow, \\times, or \\ce{...}.',
    '- Instead of LaTeX, write clean textbook Unicode directly: subscripts/superscripts like H₂O, NH₃, CO₂, H₂SO₄, C₆H₁₂O₆, 10²³, m/s², at², Na⁺, SO₄²⁻, arrows → and ⇌, math symbols ×, ÷, ±, ≈, √, Δ, ρ, π, θ, °C, and readable fractions like ½at² or (Mass / Molar Mass).',
    '- Only use code blocks (```) when the student actually asks a Computer Science or C/HTML programming question.',
    '- Start directly with the helpful educational answer—no robotic preambles, meta-commentary, or unnecessary filler.',
    '- Follow-ups ("make it shorter", "explain point 2 again", "give another example", "reveal full answer", "continue"): build directly on prior conversation turns.',
    '- Formatting: Use clean Markdown headings (##, ###), bold key terms, numbered/bulleted lists, and Markdown tables (`| ... | ... |`).',
    '- Integrity & Grounding: Never invent official Sindh Textbook page numbers or fake past-paper years. When Verified Syllabus / Uploaded Textbook / Saved Notes Context is provided below, prioritize its definitions, formulas, and chapter scope; if something is outside verified records, clearly tell the student.',
    contextNotes
      ? `\n[VERIFIED STBB SYLLABUS / UPLOADED TEXTBOOK & NOTES CONTEXT — cite accurately]:\n${String(contextNotes).slice(0, 6000)}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const transcriptTurns: string[] = [];
  if (Array.isArray(history)) {
    for (const item of history.slice(-10)) {
      if (!item || typeof item !== 'object') continue;
      const txt = String((item as { content?: unknown }).content || '').trim();
      if (!txt) continue;
      const speaker = (item as { role?: unknown }).role === 'assistant' ? 'Tutor' : 'Student';
      transcriptTurns.push(`${speaker}: ${txt.slice(0, 2400)}`);
    }
  }
  const fullSystemInstruction =
    transcriptTurns.length > 0
      ? `${systemInstruction}\n\n[RECENT CONVERSATION HISTORY — continue seamlessly from prior turns]:\n${transcriptTurns.join('\n\n')}`
      : systemInstruction;

  const interactionInput = validImagePart
    ? [
        {
          type: 'image' as const,
          mime_type: validImagePart.inlineData.mimeType,
          data: validImagePart.inlineData.data,
        },
        {
          type: 'text' as const,
          text: effectivePrompt,
        },
      ]
    : effectivePrompt;

  try {
    await mutateStore((store) => {
      store.aiUsage.totalRequests += 1;
      store.aiUsage.lastRequestAt = new Date().toISOString();
      store.aiUsage.bySubject[subjectLabel] = (store.aiUsage.bySubject[subjectLabel] || 0) + 1;
    });
  } catch {
    // Non-fatal metric update
  }

  const tutorThinkingLevel =
    styleLabel === 'long' ||
    styleLabel === 'numerical' ||
    styleLabel === 'step-by-step' ||
    activeSubMode === 'step-by-step'
      ? 'medium'
      : 'low';

  let clientDisconnected = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientDisconnected = true;
    }
  });

  const supportsThinkingLevel = (modelName: string) =>
    modelName === 'gemini-helium' || modelName === 'gemini-4-hydrogen';

  const runStreamWithModel = async (modelName: string) => {
    const responseStream = await withExponentialBackoff(
      () =>
        ai.interactions.create({
          model: modelName,
          input: interactionInput,
          system_instruction: fullSystemInstruction,
          ...(supportsThinkingLevel(modelName)
            ? { generation_config: { thinking_level: tutorThinkingLevel } }
            : {}),
          stream: true,
          store: false,
        }),
      { maxRetries: modelName === GEMINI_FALLBACK_MODEL ? 1 : 0, modelName }
    );

    let emitted = false;
    let headersPrepared = false;
    const ensureStreamHeaders = () => {
      if (headersPrepared || res.headersSent || clientDisconnected) return;
      headersPrepared = true;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      if (typeof res.flushHeaders === 'function') res.flushHeaders();
    };

    for await (const event of responseStream) {
      if (clientDisconnected) break;
      if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
        ensureStreamHeaders();
        emitted = true;
        res.write(`data: ${JSON.stringify({ text: event.delta.text })}\n\n`);
      }
    }
    if (clientDisconnected) {
      return;
    }
    if (!emitted) {
      if (!res.headersSent) {
        throw new Error('Empty stream response from Gemini model.');
      }
      res.write(
        `data: ${JSON.stringify({
          error:
            'No response was returned by AI Tutor. Please retry. / اے آئی ٹیوٹر سے جواب موصول نہیں ہوا، براہِ کرم دوبارہ کوشش کریں۔',
        })}\n\n`
      );
    }
    ensureStreamHeaders();
    res.write('data: [DONE]\n\n');
    res.end();
  };

  const runUnaryWithModel = async (modelName: string) => {
    const interaction = await withExponentialBackoff(
      () =>
        ai.interactions.create({
          model: modelName,
          input: interactionInput,
          system_instruction: fullSystemInstruction,
          ...(supportsThinkingLevel(modelName)
            ? { generation_config: { thinking_level: tutorThinkingLevel } }
            : {}),
          store: false,
        }),
      { maxRetries: modelName === GEMINI_FALLBACK_MODEL ? 1 : 0, modelName }
    );
    const outText = extractInteractionText(interaction);
    if (!outText) {
      res.status(502).json({
        error:
          'AI Tutor returned an empty response. Please try rephrasing or retry. / اے آئی ٹیوٹر نے خالی جواب دیا، براہِ کرم دوبارہ کوشش کریں۔',
      });
      return;
    }
    res.json({ text: outText, source: 'gemini', model: modelName });
  };

  const preferredPrimary = getPreferredPrimaryModel();

  try {
    if (stream === true) {
      try {
        await runStreamWithModel(preferredPrimary);
      } catch (primaryErr: unknown) {
        if (preferredPrimary !== GEMINI_FALLBACK_MODEL && isFallbackWorthyError(primaryErr) && !res.headersSent) {
          markPrimaryModelCooldown(primaryErr);
          logger.warn('gemini_stream_fallback', {
            fromModel: preferredPrimary,
            toModel: GEMINI_FALLBACK_MODEL,
            reason: primaryErr instanceof Error ? primaryErr.message : String(primaryErr),
          });
          await runStreamWithModel(GEMINI_FALLBACK_MODEL);
        } else {
          throw primaryErr;
        }
      }
      return;
    }

    try {
      await runUnaryWithModel(preferredPrimary);
    } catch (primaryErr: unknown) {
      if (preferredPrimary !== GEMINI_FALLBACK_MODEL && isFallbackWorthyError(primaryErr)) {
        markPrimaryModelCooldown(primaryErr);
        logger.warn('gemini_unary_fallback', {
          fromModel: preferredPrimary,
          toModel: GEMINI_FALLBACK_MODEL,
          reason: primaryErr instanceof Error ? primaryErr.message : String(primaryErr),
        });
        await runUnaryWithModel(GEMINI_FALLBACK_MODEL);
      } else {
        throw primaryErr;
      }
    }
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Gemini request failed.';
    logger.warn('gemini_tutor_error', { model: GEMINI_MODEL, reason: rawMsg });
    logSystemError('/api/ai/tutor', rawMsg, 'warn');
    const { status, message: friendlyMsg } = formatBilingualGeminiError(err);
    if (!res.headersSent) {
      res.status(status).json({ error: friendlyMsg });
    } else {
      res.write(`data: ${JSON.stringify({ error: friendlyMsg })}\n\n`);
      res.end();
    }
  }
});

aiRouter.post('/api/ai/evaluate-written', rateLimitAi, async (req, res) => {
  const {
    question,
    modelAnswer,
    studentAnswer,
    marks,
    classLevel,
    subject,
    subjectCategory,
    questionSubType,
    rubricCriteria,
    language,
    structured,
  } = req.body || {};

  if (typeof question !== 'string' || typeof studentAnswer !== 'string' || studentAnswer.trim().length < 5) {
    res.status(400).json({ error: 'Please write at least a brief answer before requesting AI rubric review.' });
    return;
  }
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      aiUnconfigured: true,
      error: `${AI_UNAVAILABLE_BILINGUAL}`,
    });
    return;
  }
  const totalMarks = clampInt(marks, 1, 25, 4);
  const subTypeLabel = String(questionSubType || 'written').slice(0, 40);
  const catLabel = String(subjectCategory || subject || 'general').slice(0, 40);
  const rubricNotes =
    Array.isArray(rubricCriteria) && rubricCriteria.length > 0
      ? `Key Marking Rubric Criteria:\n- ${rubricCriteria.slice(0, 8).map(String).join('\n- ')}`
      : '';

  const disciplineGuideline =
    catLabel === 'mathematics' || subTypeLabel === 'numerical' || subTypeLabel === 'derivation'
      ? 'Award honest partial step credit: Formula/Given Data (~25%), Correct Substitution/Logical Steps (~45%), Final Accurate Result with Units/QED (~30%). Do not mark zero for minor arithmetic slips if method is sound.'
      : catLabel.startsWith('language') ||
        ['essay', 'letter', 'comprehension', 'translation', 'grammar', 'tashreeh', 'khulasa'].includes(subTypeLabel)
      ? 'Accept equivalent meaning and valid paraphrasing! Do not penalize synonyms or alternate valid phrasing in English, Urdu, or Sindhi. Check format/salutation for letters/applications, grammar accuracy, and clarity of expression.'
      : catLabel === 'computer-science' || subTypeLabel === 'code'
      ? 'Grade algorithm logic, correct loop/condition flow, and variable handling with reasonable tolerance for minor formatting differences.'
      : 'Award credit for accurate core definition, scientific keywords, balanced equations/examples, and clear structure.';

  const langSys =
    language === 'ur' || subject === 'urdu'
      ? 'Respond in clear Urdu script using plain Unicode symbols (no raw LaTeX). Always clearly state marks as Estimated Practice Marks.'
      : subject === 'sindhi'
      ? 'Respond respectfully in clear Sindhi or bilingual English-Sindhi as appropriate using plain Unicode symbols. Always label marks as Estimated Practice Marks.'
      : 'Evaluate fairly according to BISE Hyderabad / BSEK Karachi marking schemes in clear human English using plain Unicode symbols (never raw LaTeX). Label marks as Estimated Practice Marks.';

  try {
    if (structured) {
      const response = await generateWithFallback(ai, {
        input: [
          `Evaluate this Class ${classLevel === '10' ? '10' : '9'} ${String(subject || '')} (${subTypeLabel}) written answer according to Sindh Board (BISE/BSEK) marking criteria (Total Marks: ${totalMarks}).`,
          `Marking Rule: ${disciplineGuideline}`,
          rubricNotes,
          `Question: ${question.slice(0, 1200)}`,
          modelAnswer ? `Reference Model Answer:\n${String(modelAnswer).slice(0, 2500)}` : '',
          `Student Answer:\n${studentAnswer.slice(0, 3500)}`,
          `Return JSON with estimatedMarks (0 to ${totalMarks}, in 0.5 increments), coveredPoints (array), missingPoints (array), corrections (array of concrete fixes for student mistakes), and improvementTip (string). Give 0 marks if the student answer is gibberish, off-topic, or factually wrong.`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        system_instruction: langSys,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              estimatedMarks: { type: 'number' },
              coveredPoints: { type: 'array', items: { type: 'string' } },
              missingPoints: { type: 'array', items: { type: 'string' } },
              corrections: { type: 'array', items: { type: 'string' } },
              improvementTip: { type: 'string' },
            },
          },
        },
      });
      const cleanedJson = (response.output_text || '{}')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsed = JSON.parse(cleanedJson || '{}') as {
        estimatedMarks?: number;
        coveredPoints?: string[];
        missingPoints?: string[];
        corrections?: string[];
        improvementTip?: string;
      };
      const est = Math.max(0, Math.min(totalMarks, Math.round((Number(parsed.estimatedMarks) || 0) * 2) / 2));
      const covered = Array.isArray(parsed.coveredPoints) ? parsed.coveredPoints.map(String) : [];
      const missing = Array.isArray(parsed.missingPoints) ? parsed.missingPoints.map(String) : [];
      const corrections = Array.isArray(parsed.corrections) ? parsed.corrections.map(String) : [];
      const tip = String(parsed.improvementTip || '').trim();
      const feedback = [
        `**Estimated Practice Marks (AI Rubric):** ${est} / ${totalMarks}`,
        covered.length ? `**Key Points Covered:**\n${covered.map((c) => `- ${c}`).join('\n')}` : '',
        missing.length ? `**Missing for Full Marks:**\n${missing.map((m) => `- ${m}`).join('\n')}` : '',
        corrections.length ? `**Specific Corrections:**\n${corrections.map((c) => `- ${c}`).join('\n')}` : '',
        tip ? `**Improvement Tip:** ${tip}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      res.json({
        feedback,
        estimatedMarks: est,
        maxMarks: totalMarks,
        isEstimatedPracticeMarks: true,
        evaluationDisclaimer: 'AI Practice Estimate — Not Official BISE Examiner Marks',
        coveredPoints: covered,
        missingPoints: missing,
        corrections,
        idealModelAnswer: modelAnswer ? String(modelAnswer).slice(0, 2500) : '',
        improvementTip: tip,
      });
      return;
    }

    const response = await generateWithFallback(ai, {
      input: [
        `Evaluate this Class ${classLevel === '10' ? '10' : '9'} ${String(subject || '')} (${subTypeLabel}) written answer according to Sindh Board (BISE/BSEK) marking criteria (Total Marks: ${totalMarks}).`,
        `Marking Rule: ${disciplineGuideline}`,
        rubricNotes,
        `Question: ${question.slice(0, 1200)}`,
        modelAnswer ? `Reference Model Answer:\n${String(modelAnswer).slice(0, 2500)}` : '',
        `Student Answer:\n${studentAnswer.slice(0, 3500)}`,
        `Provide: 1) Estimated Practice Marks out of ${totalMarks}, 2) Key Points Covered, 3) Missing Points for Full Marks, 4) One Improvement Tip.`,
      ]
        .filter(Boolean)
        .join('\n\n'),
      system_instruction: langSys,
    });
    res.json({ feedback: response.output_text || '', isEstimatedPracticeMarks: true });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Written evaluation failed.';
    logSystemError('/api/ai/evaluate-written', rawMsg, 'warn');
    const { status, message } = formatBilingualGeminiError(err);
    res.status(status).json({ error: message });
  }
});

aiRouter.post('/api/ai/summarize-note', rateLimitAi, async (req, res) => {
  const { title, subject, classLevel, content } = req.body || {};
  if (typeof content !== 'string' || content.trim().length < 10) {
    res.status(400).json({ error: 'Note content must be at least 10 characters.' });
    return;
  }
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      aiUnconfigured: true,
      error: AI_UNAVAILABLE_BILINGUAL,
      fallbackRecommended: true,
    });
    return;
  }
  try {
    const response = await generateWithFallback(ai, {
      input: `Create concise Sindh Board Matric Class ${classLevel === '10' ? '10' : '9'} revision bullet points and 2 quick self-check questions for this ${String(subject || '')} note titled "${String(title || 'Study Note')}":\n\n${content.slice(0, 6000)}`,
      system_instruction:
        'Produce crisp, natural-language exam revision notes suitable for BISE Hyderabad and BSEK Karachi Class 9-10 students using readable Unicode symbols (no raw LaTeX $...$ or backslash syntax).',
    });
    res.json({ summary: response.output_text || '' });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'AI summarization failed.';
    logger.warn('gemini_summarize_error', { reason: rawMsg });
    const { status, message } = formatBilingualGeminiError(err);
    res.status(status).json({ error: message });
  }
});

aiRouter.post('/api/ai/generate-questions', rateLimitAi, async (req, res) => {
  const {
    classLevel,
    subject,
    chapterTitle,
    count,
    difficulty,
    language,
    weakTopics,
    questionType,
    languageFocus,
  } = req.body || {};
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      aiUnconfigured: true,
      error: AI_UNAVAILABLE_BILINGUAL,
      fallbackRecommended: true,
    });
    return;
  }
  const safeCount = clampInt(count, 1, 10, 3);
  const safeDifficulty =
    difficulty === 'easy' || difficulty === 'hard' || difficulty === 'medium'
      ? difficulty
      : 'mixed Sindh Board board-exam';
  const safeQType = questionType === 'short' || questionType === 'long' ? questionType : 'mcq';
  const weakFocus =
    Array.isArray(weakTopics) && weakTopics.length > 0
      ? ` Emphasize these student weak topics where appropriate: ${weakTopics.slice(0, 5).map(String).join(', ')}.`
      : '';
  const langFocusStr =
    typeof languageFocus === 'string' && languageFocus.trim()
      ? ` Focus especially on ${languageFocus.trim().slice(0, 120)}.`
      : '';
  const langGuide =
    language === 'ur' || subject === 'urdu'
      ? ' Write questions, options, and answers in clean Urdu script (اردو).'
      : subject === 'sindhi'
      ? ' Write questions, options, and answers in clean Sindhi script (سنڌي).'
      : language === 'roman-ur'
      ? ' Write questions and explanations in natural Roman Urdu with standard English scientific terms.'
      : '';

  try {
    if (safeQType === 'short' || safeQType === 'long') {
      const marksDefault = safeQType === 'long' ? 8 : 3;
      const response = await generateWithFallback(ai, {
        input: `Generate ${safeCount} Sindh Textbook Board Class ${classLevel === '10' ? '10' : '9'} ${String(subject || 'biology')} Section ${safeQType === 'long' ? 'C (Detailed/Long)' : 'B (Short)'} exam questions at ${safeDifficulty} difficulty on "${String(chapterTitle || 'Core Syllabus')}" with concise model marking answers, keyPoints array, marks (${marksDefault}), and topic tag using plain Unicode symbols (never raw LaTeX $...$).${weakFocus}${langFocusStr}${langGuide}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                answer: { type: 'string' },
                keyPoints: { type: 'array', items: { type: 'string' } },
                marks: { type: 'integer' },
                topic: { type: 'string' },
                difficulty: { type: 'string' },
              },
            },
          },
        },
      });
      const cleanedJson = (response.output_text || '[]')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsed = JSON.parse(cleanedJson || '[]');
      res.json({ questions: Array.isArray(parsed) ? parsed : [] });
      return;
    }

    const response = await generateWithFallback(ai, {
      input: `Generate ${safeCount} Sindh Textbook Board Class ${classLevel === '10' ? '10' : '9'} ${String(subject || 'biology')} conceptual multiple-choice practice questions at ${safeDifficulty} difficulty on "${String(chapterTitle || 'Core Syllabus')}" with 4 distinct options each, correctIndex (0-3), topic tag, and concise explanation explaining why the right option is correct using plain Unicode symbols (never raw LaTeX $...$). Avoid trivial or repetitive items.${weakFocus}${langFocusStr}${langGuide}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              question: { type: 'string' },
              options: { type: 'array', items: { type: 'string' } },
              correctIndex: { type: 'integer' },
              explanation: { type: 'string' },
              topic: { type: 'string' },
              difficulty: { type: 'string' },
            },
          },
        },
      },
    });
    const cleanedMcqJson = (response.output_text || '[]')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleanedMcqJson || '[]');
    res.json({ questions: Array.isArray(parsed) ? parsed : [] });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Question generation failed.';
    logger.warn('gemini_generate_questions_error', { reason: rawMsg });
    const { status, message } = formatBilingualGeminiError(err);
    res.status(status).json({ error: message });
  }
});

aiRouter.post('/api/ai/revision-plan', rateLimitAi, async (req, res) => {
  const { classLevel, weakTopics, targetExamDate } = req.body || {};
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      aiUnconfigured: true,
      error: AI_UNAVAILABLE_BILINGUAL,
      fallbackRecommended: true,
    });
    return;
  }
  try {
    const response = await generateWithFallback(ai, {
      input: `Create 4 actionable study tasks for a Sindh Board Class ${classLevel === '10' ? '10' : '9'} student targeting exam date ${String(targetExamDate || 'upcoming board exams').slice(0, 40)}. Focus on weak topics: ${Array.isArray(weakTopics) && weakTopics.length ? weakTopics.slice(0, 8).map(String).join(', ') : 'Core Biology, Physics, Chemistry, and Math chapters'}.`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              subject: { type: 'string' },
              priority: { type: 'string' },
              daysFromNow: { type: 'integer' },
              notes: { type: 'string' },
            },
          },
        },
      },
    });
    const cleanedPlanJson = (response.output_text || '[]')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleanedPlanJson || '[]');
    res.json({ tasks: Array.isArray(parsed) ? parsed : [] });
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : 'Revision plan generation failed.';
    logger.warn('gemini_revision_plan_error', { reason: rawMsg });
    const { status, message } = formatBilingualGeminiError(err);
    res.status(status).json({ error: message });
  }
});
