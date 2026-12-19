import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCandidate, rankCandidates } from './matcher.js';

const jd = 'Senior engineer with 5+ years experience using React, TypeScript and Node.js. Bachelor degree required.';
test('matches role related terms and includes direct resume evidence', () => {
  const result = analyzeCandidate({ name: 'Synthetic Candidate', text: '6 years experience using React, TypeScript and Node.js. Bachelor degree in computing.' }, jd);
  assert.ok(result.score > 70);
  assert.ok(result.skills.includes('React'));
  assert.ok(result.evidence.some(x => x.quote.toLowerCase().includes('react')));
});
test('reports gaps and does not change score based on protected characteristics', () => {
  const base = { name: 'A', text: '2 years experience with Python.' };
  const first = analyzeCandidate(base, jd);
  const second = analyzeCandidate({ ...base, text: `${base.text} Age 60, gender female, religion example.` }, jd);
  assert.equal(first.score, second.score);
  assert.ok(first.gaps.some(item => item.requirement === 'React'));
});
test('ranks candidates in descending score order', () => {
  const rows = rankCandidates([{ name: 'Low', text: 'Python only' }, { name: 'High', text: '5 years React TypeScript Node.js bachelor degree' }], jd);
  assert.equal(rows[0].name, 'High');
});
