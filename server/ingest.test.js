import test from 'node:test';
import assert from 'node:assert/strict';
import { insertParsedResumes } from './ingest.js';

test('resume ingestion skips empty and exact-text duplicate uploads across batches', () => {
  const inserted = [];
  const insert = { run: (...values) => { inserted.push(values); return { lastInsertRowid: inserted.length }; } };
  const existing = 'Verified candidate resume text with enough length to ingest.';
  const fresh = 'Another synthetic resume with distinct complete extracted text.';
  const result = insertParsedResumes([
    { file: { originalname: 'old-copy.pdf' }, text: existing },
    { file: { originalname: 'empty.pdf' }, text: '  ' },
    { file: { originalname: 'new.pdf' }, text: fresh },
    { file: { originalname: 'same-batch.docx' }, text: fresh }
  ], insert, [existing]);
  assert.equal(result.added.length, 1);
  assert.equal(result.skipped, 3);
  assert.deepEqual(inserted[0].slice(0, 2), ['new', 'new.pdf']);
  assert.equal(inserted[0][2], fresh);
});
