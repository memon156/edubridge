import { describe, expect, it } from 'vitest';
import {
  buildBlankTemplate,
  parseBulkImportText,
} from '../utils/bulkImportValidator';

describe('Task 5: Bulk content import validator', () => {
  it('rejects items marked verified when sourceReference is blank or missing', () => {
    const json = JSON.stringify([
      {
        id: 'mcq-1',
        classLevel: '9',
        subject: 'biology',
        chapterId: 'ch-1',
        language: 'English',
        sourceReference: '',
        contentStatus: 'verified',
        question: 'Sample question?',
        options: ['A', 'B', 'C', 'D'],
        correctIndex: 1,
        explanation: 'Explanation text',
      },
    ]);

    const res = parseBulkImportText('mcqs', json, 'json');
    expect(res.validRows).toHaveLength(0);
    expect(res.errors.some((e) => e.field === 'sourceReference' && /verified/i.test(e.message))).toBe(true);
  });

  it('accepts valid verified rows that include a real sourceReference and parses CSV pipe options', () => {
    const csv = [
      'id,classLevel,subject,chapterId,language,sourceReference,contentStatus,question,options,correctIndex,explanation,difficulty',
      'mcq-csv-1,9,biology,ch-1,English,"STBB Bio 9 p.12",verified,"Sample question?","Opt A|Opt B|Opt C|Opt D",2,"Because reason",medium',
    ].join('\n');

    const res = parseBulkImportText('mcqs', csv, 'csv');
    expect(res.errors).toHaveLength(0);
    expect(res.validRows).toHaveLength(1);
    expect(res.validRows[0].collectionName).toBe('adminMcqs');
    expect(res.validRows[0].sourceReference).toBe('STBB Bio 9 p.12');
    expect(res.validRows[0].data.options).toEqual(['Opt A', 'Opt B', 'Opt C', 'Opt D']);
  });

  it('generates header-only CSV and blank JSON templates with no invented content', () => {
    const csvTpl = buildBlankTemplate('chapters', 'csv');
    expect(csvTpl.trim().split('\n')).toHaveLength(1);
    expect(csvTpl).toContain('sourceReference');
    expect(csvTpl).toContain('contentStatus');

    const jsonTpl = JSON.parse(buildBlankTemplate('languagePrompts', 'json')) as Array<Record<string, unknown>>;
    expect(jsonTpl).toHaveLength(1);
    expect(jsonTpl[0].prompt).toBe('');
    expect(jsonTpl[0].sourceReference).toBe('');
  });

  it('rejects invalid language and missing required fields per row', () => {
    const json = JSON.stringify([
      {
        classLevel: '11',
        subject: '',
        chapterId: '',
        language: 'French',
        contentStatus: 'draft',
        type: 'essay',
        question: '',
        answer: '',
      },
    ]);

    const res = parseBulkImportText('questions', json, 'json');
    expect(res.validRows).toHaveLength(0);
    const fields = new Set(res.errors.map((e) => e.field));
    expect(fields.has('classLevel')).toBe(true);
    expect(fields.has('subject')).toBe(true);
    expect(fields.has('chapterId')).toBe(true);
    expect(fields.has('language')).toBe(true);
    expect(fields.has('sourceReference')).toBe(true);
    expect(fields.has('type')).toBe(true);
  });
});
