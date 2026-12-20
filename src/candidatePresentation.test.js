import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResumeEvidence, extractResumeProfile, splitHighlightedText } from './candidatePresentation.js';

test('uses the resume header for candidate name and role instead of filename metadata', () => {
  const text = 'SYNTHETIC SAMPLE - FOR TESTING ONLY\nPriya Sharma\nSENIOR PRODUCT ENGINEER\npriya@example.com\nPROFESSIONAL SUMMARY\nProduct engineer with 7 years experience.';
  assert.deepEqual(extractResumeProfile(text), { displayName: 'Priya Sharma', role: 'SENIOR PRODUCT ENGINEER' });
});

test('evidence snippets are unique, labeled by source line and traceable to resume text', () => {
  const text = [
    'Rahul Mehta', 'FULL STACK ENGINEER', 'CORE SKILLS', 'React, TypeScript, Node.js',
    'PROFESSIONAL EXPERIENCE', 'Software Engineer | Example Labs',
    '- Built a React dashboard in TypeScript for customer analytics.',
    '- Developed Node.js APIs and reduced request latency by 30%.',
    'SELECTED PROJECTS', '- Created another React dashboard.'
  ].join('\n');
  const evidence = buildResumeEvidence(text, ['React', 'TypeScript', 'Node.js']);
  assert.ok(evidence.length >= 2);
  assert.equal(new Set(evidence.map(item => item.quote.toLowerCase())).size, evidence.length);
  for (const item of evidence) {
    const tracedText = text.split('\n').slice(item.lineStart - 1, item.lineEnd).map(line => line.trim()).join(' ').replace(/^[-•]\s*/, '').replace(/\s+/g, ' ');
    assert.equal(tracedText, item.quote);
    assert.ok(item.lineStart > 0);
    assert.ok(item.lineEnd >= item.lineStart);
    assert.ok(item.terms.length > 0);
  }
  assert.ok(evidence[0].quote.includes('React dashboard in TypeScript'));
});

test('highlights matched technical terms without highlighting substrings', () => {
  const parts = splitHighlightedText('Built with Node.js and React Native.', ['node.js', 'react']);
  assert.deepEqual(parts.filter(part => part.matched).map(part => part.text), ['Node.js', 'React']);
  assert.equal(parts.map(part => part.text).join(''), 'Built with Node.js and React Native.');
});\n
test('recognizes title-cased role immediately below a candidate name', () => {
  const text = 'Maya Chen\\nSenior Product Engineer\\n8 years experience building React interfaces.';
  assert.deepEqual(extractResumeProfile(text), { displayName: 'Maya Chen', role: 'Senior Product Engineer' });
});
