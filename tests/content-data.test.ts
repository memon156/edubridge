import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { CHAPTERS, MCQ_BANK, SOLVED_QA, SUBJECT_META } from '../src/data/curriculum';
import { SCIENCE_DIAGRAMS } from '../src/data/diagrams';
import { FORMULAS } from '../src/data/formulas';
import { PAPER_INTELLIGENCE_DATASETS } from '../src/data/intelligence';
import { INITIAL_PAST_PAPERS } from '../src/data/pastPapers';
import { CURATED_STUDY_NOTES } from '../src/data/studyNotes';
import { INITIAL_TEXTBOOKS } from '../src/data/textbooks';

function assertUniqueIds(label: string, items: Array<{ id: string }>) {
  const ids = items.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, `${label} contains duplicate IDs`);
  assert.ok(ids.every((id) => typeof id === 'string' && id.trim().length > 0), `${label} contains an empty ID`);
}

function assertValidUrl(label: string, value: string) {
  const parsed = new URL(value, 'https://edubridge.invalid');
  assert.ok(['http:', 'https:'].includes(parsed.protocol), `${label} has an unsupported URL: ${value}`);
}

function assertLocalAssetExists(label: string, value?: string) {
  if (!value?.startsWith('/assets/')) return;
  const assetPath = path.join(process.cwd(), 'public', value.replace(/^\//, ''));
  assert.ok(existsSync(assetPath), `${label} points to a missing local asset: ${value}`);
}

test('curriculum identifiers and subject references are consistent', () => {
  assertUniqueIds('subjects', SUBJECT_META);
  assertUniqueIds('chapters', CHAPTERS);
  const subjectIds = new Set(SUBJECT_META.map((item) => item.id));
  for (const chapter of CHAPTERS) {
    assert.ok(subjectIds.has(chapter.subject), `Unknown subject on chapter ${chapter.id}`);
    assert.ok(['9', '10'].includes(chapter.classLevel), `Invalid class on chapter ${chapter.id}`);
  }
});

test('MCQ bank has valid options, answers, and subject references', () => {
  assertUniqueIds('MCQ bank', MCQ_BANK);
  const subjectIds = new Set(SUBJECT_META.map((item) => item.id));
  for (const question of MCQ_BANK) {
    assert.ok(subjectIds.has(question.subject), `Unknown subject on MCQ ${question.id}`);
    assert.equal(question.options.length, 4, `MCQ ${question.id} must have four options`);
    assert.ok(question.options.every((option) => typeof option === 'string' && option.trim()), `MCQ ${question.id} has an empty option`);
    assert.ok(Number.isInteger(question.correctIndex) && question.correctIndex >= 0 && question.correctIndex < 4, `MCQ ${question.id} has an invalid answer index`);
  }
});

test('solved questions reference known subjects and have usable answers', () => {
  assertUniqueIds('solved Q&A', SOLVED_QA);
  const subjectIds = new Set(SUBJECT_META.map((item) => item.id));
  for (const item of SOLVED_QA) {
    assert.ok(subjectIds.has(item.subject), `Unknown subject on solved question ${item.id}`);
    assert.ok(item.question.trim().length > 0, `Solved question ${item.id} has no question`);
    assert.ok(item.answer.trim().length > 0, `Solved question ${item.id} has no answer`);
  }
});

test('past papers have unique IDs, valid years, and safe source URLs', () => {
  assertUniqueIds('past papers', INITIAL_PAST_PAPERS);
  for (const paper of INITIAL_PAST_PAPERS) {
    assert.ok(Number.isInteger(paper.year) && paper.year >= 2010 && paper.year <= new Date().getFullYear(), `Past paper ${paper.id} has an invalid year`);
    if (paper.url) assertValidUrl(`Past paper ${paper.id}`, paper.url);
    assertLocalAssetExists(`Past paper ${paper.id}`, paper.url);
  }
});

test('textbook and curated-note local PDF links resolve to committed assets', () => {
  assertUniqueIds('textbooks', INITIAL_TEXTBOOKS);
  assertUniqueIds('curated study notes', CURATED_STUDY_NOTES);
  for (const book of INITIAL_TEXTBOOKS) {
    if (book.pdfUrl) {
      assertValidUrl(`Textbook ${book.id}`, book.pdfUrl);
      assertLocalAssetExists(`Textbook ${book.id}`, book.pdfUrl);
    }
  }
  for (const note of CURATED_STUDY_NOTES) {
    assertValidUrl(`Study note ${note.id}`, note.pdfUrl);
    assertLocalAssetExists(`Study note ${note.id}`, note.pdfUrl);
  }
});

test('diagrams, formulas, and sample paper intelligence are structurally valid', () => {
  assertUniqueIds('science diagrams', SCIENCE_DIAGRAMS);
  assertUniqueIds('formulas', FORMULAS);
  for (const diagram of SCIENCE_DIAGRAMS) {
    assert.ok(diagram.title.trim(), `Diagram ${diagram.id} has no title`);
    assert.ok(Array.isArray(diagram.annotations), `Diagram ${diagram.id} has no annotations array`);
  }
  for (const formula of FORMULAS) {
    assert.ok(formula.name.trim() && formula.equation.trim(), `Formula ${formula.id} is missing its name or equation`);
  }
  for (const dataset of PAPER_INTELLIGENCE_DATASETS) {
    assert.equal(dataset.isSampleData, true, `Paper intelligence dataset ${dataset.subject}/${dataset.classLevel} must be labeled as sample data`);
    assert.ok(dataset.methodologyNote.trim(), `Paper intelligence dataset ${dataset.subject}/${dataset.classLevel} needs a methodology note`);
  }
});
