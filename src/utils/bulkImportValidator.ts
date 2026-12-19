import type { ClassLevel, ContentStatus, MediumLanguage } from '../types/edu';

export type BulkImportKind = 'chapters' | 'mcqs' | 'questions' | 'languagePrompts';
export type BulkImportFormat = 'json' | 'csv';

export const COLLECTION_FOR_IMPORT_KIND: Record<BulkImportKind, string> = {
  chapters: 'customChapters',
  mcqs: 'adminMcqs',
  questions: 'shortLongQuestions',
  languagePrompts: 'languagePrompts',
};

export interface ImportRowError {
  row: number;
  field: string;
  message: string;
}

export interface ValidatedImportRow {
  row: number;
  id: string;
  collectionName: string;
  data: Record<string, unknown>;
  previewTitle: string;
  classLevel: ClassLevel;
  subject: string;
  chapterId: string;
  language: MediumLanguage;
  sourceReference: string;
  contentStatus: ContentStatus;
}

export interface BulkImportParseResult {
  totalRows: number;
  validRows: ValidatedImportRow[];
  errors: ImportRowError[];
}

const VALID_CLASS_LEVELS = new Set<string>(['9', '10']);
const VALID_LANGUAGES = new Set<string>(['English', 'Urdu', 'Sindhi']);
const VALID_STATUSES = new Set<string>(['draft', 'under-review', 'verified', 'published']);
const VALID_PROMPT_CATEGORIES = new Set<string>(['short', 'long', 'grammar', 'essay']);
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,120}$/;

function sanitizeId(raw: unknown, prefix: string, rowNum: number): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (SAFE_ID_RE.test(s)) return s;
  const cleaned = s
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  if (cleaned) return cleaned;
  return `${prefix}-row-${rowNum}-${Date.now().toString(36).slice(-4)}`;
}

export function parseCsvRecords(rawCsv: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  const text = rawCsv.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }
  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const records: Array<Record<string, string>> = [];

  for (let r = 1; r < rows.length; r += 1) {
    const values = rows[r];
    if (values.every((v) => v.length === 0)) continue;
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (!key) continue;
      obj[key] = values[c] ?? '';
    }
    records.push(obj);
  }

  return records;
}

function asNonEmptyString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function normalizeClassLevel(val: unknown): ClassLevel | null {
  const s = String(val ?? '').trim();
  return VALID_CLASS_LEVELS.has(s) ? (s as ClassLevel) : null;
}

export function validateBulkImportRows(
  kind: BulkImportKind,
  rawRows: Array<Record<string, unknown>>
): BulkImportParseResult {
  const validRows: ValidatedImportRow[] = [];
  const errors: ImportRowError[] = [];
  const collectionName = COLLECTION_FOR_IMPORT_KIND[kind];

  rawRows.forEach((rec, idx) => {
    const rowNum = idx + 1;
    const rowErrors: ImportRowError[] = [];
    const pushErr = (field: string, message: string) => {
      rowErrors.push({ row: rowNum, field, message });
    };

    const classLevel = normalizeClassLevel(rec.classLevel);
    if (!classLevel) pushErr('classLevel', 'Must be "9" or "10".');

    const subject = asNonEmptyString(rec.subject).toLowerCase();
    if (!subject) pushErr('subject', 'Required (e.g. biology, physics, english).');

    const chapterId = asNonEmptyString(rec.chapterId);
    if (!chapterId) pushErr('chapterId', 'Required chapter identifier.');

    const languageRaw = asNonEmptyString(rec.language);
    if (!VALID_LANGUAGES.has(languageRaw)) {
      pushErr('language', 'Must be "English", "Urdu", or "Sindhi".');
    }

    const hasSourceField = Object.prototype.hasOwnProperty.call(rec, 'sourceReference');
    const sourceReference = asNonEmptyString(rec.sourceReference);
    if (!hasSourceField) {
      pushErr('sourceReference', 'Field is required (textbook page or paper year, or leave blank only when status is not "verified").');
    }

    const contentStatusRaw = asNonEmptyString(rec.contentStatus);
    if (!VALID_STATUSES.has(contentStatusRaw)) {
      pushErr('contentStatus', 'Must be "draft", "under-review", "verified", or "published".');
    }

    if (contentStatusRaw === 'verified' && !sourceReference) {
      pushErr(
        'sourceReference',
        'Items without a non-empty sourceReference (textbook page or paper year) cannot be marked "verified".'
      );
    }

    const id = sanitizeId(rec.id, kind, rowNum);
    let previewTitle: string;
    let payload: Record<string, unknown>;

    if (kind === 'chapters') {
      const title = asNonEmptyString(rec.title);
      if (!title) pushErr('title', 'Chapter title is required.');
      previewTitle = title || id;
      const chapterNumber = Number.parseInt(String(rec.number ?? idx + 1), 10);
      payload = {
        id,
        title,
        titleUr: asNonEmptyString(rec.titleUr) || title,
        number: Number.isFinite(chapterNumber) && chapterNumber > 0 ? chapterNumber : idx + 1,
        summary: asNonEmptyString(rec.summary),
        classLevel: classLevel || '9',
        subject,
        chapterId,
        language: languageRaw,
        sourceReference,
        contentStatus: contentStatusRaw,
      };
    } else if (kind === 'mcqs') {
      const question = asNonEmptyString(rec.question);
      if (!question) pushErr('question', 'Question text is required.');

      let options: string[] = [];
      if (Array.isArray(rec.options)) {
        options = rec.options.map((o) => String(o ?? '').trim()).filter(Boolean);
      } else if (typeof rec.options === 'string' && rec.options.trim()) {
        options = rec.options.split('|').map((o) => o.trim()).filter(Boolean);
      }
      if (options.length !== 4) {
        pushErr('options', 'Must provide exactly 4 options (array in JSON or pipe-separated "A|B|C|D" in CSV).');
      }

      const correctIndex = Number.parseInt(String(rec.correctIndex ?? ''), 10);
      if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
        pushErr('correctIndex', 'Must be an integer from 0 to 3.');
      }

      const explanation = asNonEmptyString(rec.explanation);
      if (!explanation) pushErr('explanation', 'Explanation is required.');

      previewTitle = question.slice(0, 90) || id;
      payload = {
        id,
        question,
        options,
        correctIndex,
        explanation,
        difficulty: asNonEmptyString(rec.difficulty) || 'medium',
        sourceTier: sourceReference ? 'stbb-textbook' : 'ai-conceptual-practice',
        classLevel: classLevel || '9',
        subject,
        chapterId,
        language: languageRaw,
        sourceReference,
        contentStatus: contentStatusRaw,
      };
    } else if (kind === 'questions') {
      const qType = asNonEmptyString(rec.type).toLowerCase();
      if (qType !== 'short' && qType !== 'long') {
        pushErr('type', 'Must be "short" or "long".');
      }
      const question = asNonEmptyString(rec.question);
      if (!question) pushErr('question', 'Question text is required.');
      const answer = asNonEmptyString(rec.answer);
      if (!answer) pushErr('answer', 'Model answer is required.');

      const marks = Number.parseInt(String(rec.marks ?? (qType === 'long' ? 6 : 3)), 10);
      previewTitle = question.slice(0, 90) || id;
      payload = {
        id,
        type: qType === 'long' ? 'long' : 'short',
        question,
        answer,
        marks: Number.isFinite(marks) && marks > 0 && marks <= 30 ? marks : qType === 'long' ? 6 : 3,
        difficulty: asNonEmptyString(rec.difficulty) || 'medium',
        sourceTier: sourceReference ? 'stbb-textbook' : 'ai-conceptual-practice',
        classLevel: classLevel || '9',
        subject,
        chapterId,
        language: languageRaw,
        sourceReference,
        contentStatus: contentStatusRaw,
      };
    } else {
      const category = asNonEmptyString(rec.category).toLowerCase();
      if (!VALID_PROMPT_CATEGORIES.has(category)) {
        pushErr('category', 'Must be "short", "long", "grammar", or "essay".');
      }
      const prompt = asNonEmptyString(rec.prompt);
      if (!prompt) pushErr('prompt', 'Prompt text is required.');

      previewTitle = prompt.slice(0, 90) || id;
      payload = {
        id,
        category,
        prompt,
        guidance: asNonEmptyString(rec.guidance),
        classLevel: classLevel || '9',
        subject,
        chapterId,
        language: languageRaw,
        sourceReference,
        contentStatus: contentStatusRaw,
      };
    }

    if (rowErrors.length > 0) {
      errors.push(...rowErrors);
    } else {
      validRows.push({
        row: rowNum,
        id,
        collectionName,
        data: payload,
        previewTitle,
        classLevel: classLevel as ClassLevel,
        subject,
        chapterId,
        language: languageRaw as MediumLanguage,
        sourceReference,
        contentStatus: contentStatusRaw as ContentStatus,
      });
    }
  });

  return {
    totalRows: rawRows.length,
    validRows,
    errors,
  };
}

export function parseBulkImportText(
  kind: BulkImportKind,
  rawText: string,
  format: BulkImportFormat
): BulkImportParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      totalRows: 0,
      validRows: [],
      errors: [{ row: 0, field: 'file', message: 'Input is empty. Upload a file or paste content.' }],
    };
  }

  let rows: Array<Record<string, unknown>>;
  if (format === 'json') {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        rows = parsed.filter((x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x));
      } else if (
        parsed &&
        typeof parsed === 'object' &&
        Array.isArray((parsed as { items?: unknown }).items)
      ) {
        rows = ((parsed as { items: unknown[] }).items).filter(
          (x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object' && !Array.isArray(x)
        );
      } else {
        return {
          totalRows: 0,
          validRows: [],
          errors: [{ row: 0, field: 'json', message: 'JSON must be an array of objects or { "items": [...] }.' }],
        };
      }
    } catch (err: unknown) {
      return {
        totalRows: 0,
        validRows: [],
        errors: [
          {
            row: 0,
            field: 'json',
            message: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
          },
        ],
      };
    }
  } else {
    rows = parseCsvRecords(trimmed);
    if (rows.length === 0) {
      return {
        totalRows: 0,
        validRows: [],
        errors: [{ row: 0, field: 'csv', message: 'CSV must include a header row and at least one data row.' }],
      };
    }
  }

  return validateBulkImportRows(kind, rows);
}

/**
 * Generates header-only CSV or blank-schema JSON templates containing NO
 * invented syllabus chapters, questions, answers, or citations.
 */
export function buildBlankTemplate(kind: BulkImportKind, format: BulkImportFormat): string {
  const baseFields: Record<string, unknown> = {
    id: '',
    classLevel: '',
    subject: '',
    chapterId: '',
    language: '',
    sourceReference: '',
    contentStatus: 'draft',
  };

  let fields: Record<string, unknown>;
  if (kind === 'chapters') {
    fields = { ...baseFields, number: '', title: '', titleUr: '', summary: '' };
  } else if (kind === 'mcqs') {
    fields = {
      ...baseFields,
      question: '',
      options: format === 'json' ? ['', '', '', ''] : '',
      correctIndex: 0,
      explanation: '',
      difficulty: 'medium',
    };
  } else if (kind === 'questions') {
    fields = {
      ...baseFields,
      type: 'short',
      question: '',
      answer: '',
      marks: 3,
      difficulty: 'medium',
    };
  } else {
    fields = {
      ...baseFields,
      category: 'short',
      prompt: '',
      guidance: '',
    };
  }

  if (format === 'json') {
    return JSON.stringify([fields], null, 2);
  }
  return Object.keys(fields).join(',') + '\n';
}
