import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCandidate, buildResumeEvidence, extractJobRequirements, extractKeywords, hasKeyword, rankCandidates } from './matching.js';

test('does not assign baseline scores to blank input or unsupported-only job requirements', () => {
  const blankResume = analyzeCandidate({ text: '  ' }, 'React developer with 5 years experience.');
  const blankJob = analyzeCandidate({ text: 'React developer with 5 years experience.' }, '  ');
  const unsupported = analyzeCandidate({ text: 'A resume with ordinary content.' }, 'Must have hands-on experience with Salesforce.');
  assert.equal(blankResume.score, null);
  assert.equal(blankResume.scoringStatus, 'unscored');
  assert.equal(blankJob.score, null);
  assert.equal(blankJob.scoringStatus, 'unscored');
  assert.equal(unsupported.score, null);
  assert.equal(unsupported.requirements.unrecognizedRequirements[0].text, 'Salesforce');
});

test('separates recognized missing skills from requirements the parser cannot recognize', () => {
  const result = analyzeCandidate({ text: 'Built React applications.' }, 'Need React, AWS and experience with Salesforce.');
  assert.ok(result.gaps.some(gap => gap.requirement === 'AWS'));
  assert.ok(!result.gaps.some(gap => gap.requirement === 'Salesforce'));
  assert.ok(result.requirements.unrecognizedRequirements.some(item => item.text === 'Salesforce'));
  assert.equal(result.scoringStatus, 'partial');
});

test('written-number experience durations parse in resumes and job descriptions', () => {
  const requirements = extractJobRequirements('Requires twenty-five years of experience with React.');
  assert.equal(requirements.experience.minimumYears, 25);
  const result = analyzeCandidate({ text: 'SUMMARY\nFive years of professional experience.\nCORE SKILLS\nReact' }, 'Requires 5 years experience with React.');
  assert.equal(result.experience.candidateYears, 5);
  assert.equal(result.experience.status, 'meets_minimum');
});

test('skill matches only receive credit when matching resume evidence can be cited', () => {
  const result = analyzeCandidate({ text: 'CONTACT\nReact: personal email react@example.invalid' }, 'Must have React.');
  assert.equal(result.skillMatches[0].status, 'missing');
  assert.equal(result.skillMatches[0].points, 0);
  assert.equal(result.skillMatches[0].evidence.length, 0);
});

test('identical evidence produces equal scores regardless of candidate-specific fields and stable ranking', () => {
  const text = '5 years of experience with React. Bachelor degree in Computer Science.';
  const jd = '5+ years experience with React. Bachelor degree in Computer Science.';
  const a = analyzeCandidate({ id: 'z', displayName: 'Different Name', text }, jd);
  const b = analyzeCandidate({ id: 'a', displayName: 'Another Name', text }, jd);
  assert.equal(a.score, b.score);
  assert.deepEqual(rankCandidates([{ id: 'z', text }, { id: 'a', text }], jd).map(item => item.id), ['a', 'z']);
});

test('filters stop words and generic job-description terms', () => {
  const terms = extractKeywords('An engineer in a product role or team with an ability to build React products.');
  assert.ok(!terms.some(term => ['an', 'in', 'or', 'product', 'engineer', 'role', 'team', 'ability'].includes(term)));
  assert.ok(terms.includes('React'));
});

test('normalizes capitalization and punctuation while preserving technical skills', () => {
  const terms = extractKeywords('node js, TypeScript, PostgreSQL, REACT, AWS, CI/CD, C++ and C#.');
  for (const skill of ['Node.js', 'TypeScript', 'PostgreSQL', 'React', 'AWS', 'CI/CD', 'C++', 'C#']) {
    assert.ok(terms.includes(skill), `expected normalized term ${skill}`);
  }
  assert.ok(hasKeyword('Built with NODE.JS, TypeScript and PostgreSQL.', 'node.js'));
  assert.ok(!hasKeyword('React components', 'act'), 'must match whole normalized tokens, not substrings');
});

test('keeps meaningful phrases but drops isolated generic phrase words', () => {
  const terms = extractKeywords('We value product experimentation and system design for this product role.');
  assert.ok(terms.includes('Product Experimentation'));
  assert.ok(terms.includes('System Design'));
  assert.equal(terms.includes('Product'), false);
});

test('evidence contains complete source sentences, exact line ranges and only meaningful matches', () => {
  const text = [
    'SYNTHETIC SAMPLE - FOR TESTING ONLY',
    'Priya Sharma',
    'Senior Product Engineer',
    'CORE SKILLS',
    'React, TypeScript, Node.js, PostgreSQL',
    'PROFESSIONAL EXPERIENCE',
    'Senior Engineer | Example Labs | 2022 - Present',
    '- Built React interfaces with TypeScript and Node.js',
    '  for customer workflows, reducing load time by 30%.',
    '- Used PostgreSQL to improve reporting query performance.'
  ].join('\n');
  const evidence = buildResumeEvidence(text, ['react', 'typescript', 'node.js', 'postgresql', 'an', 'in', 'or', 'product']);
  assert.equal(evidence[0].lineStart, 8);
  assert.equal(evidence[0].lineEnd, 9);
  assert.match(evidence[0].quote, /Built React interfaces with TypeScript and Node\.js for customer workflows, reducing load time by 30%\./);
  assert.ok(evidence.every(item => !item.terms.some(term => ['an', 'in', 'or', 'product'].includes(term))));
  assert.equal(new Set(evidence.map(item => item.quote.toLowerCase())).size, evidence.length);
});

test('gaps contain only missing meaningful JD requirements', () => {
  const result = analyzeCandidate({ text: '5 years building React apps with Node.js and PostgreSQL.' }, '5+ years using React, Node.js, PostgreSQL, AWS and product tools.');
  assert.deepEqual(result.skills, ['React', 'Node.js', 'PostgreSQL']);
  assert.deepEqual(result.gaps.map(gap => gap.requirement), ['AWS']);
});

test('does not award unstated experience or an assumed degree', () => {
  const result = analyzeCandidate({ text: 'Built React interfaces for a customer dashboard.' }, 'Require 5+ years experience, React and a bachelor degree.');
  assert.equal(result.experience.candidateYears, null);
  assert.equal(result.experience.points, 0);
  assert.equal(result.education.status, 'missing');
  assert.equal(result.education.points, 0);
  assert.ok(result.gaps.some(gap => gap.reason === 'Not evidenced in resume'));
});

test('equivalent education requires traceable relevant work evidence, not a years statement', () => {
  const jd = '5+ years experience with React. Bachelor degree in Computer Science or equivalent experience.';
  const durationOnly = analyzeCandidate({ text: '5 years of experience. B.Tech. Information Technology.' }, jd);
  assert.notEqual(durationOnly.education.status, 'equivalent_experience');
  const relevantWork = analyzeCandidate({ text: [
    'SUMMARY', '5 years of experience.', 'CORE SKILLS', 'React', 'PROFESSIONAL EXPERIENCE',
    'Software Engineer | Example Co | 2020 - Present', '- Built React features for customer workflows.',
    'EDUCATION', 'B.Tech. Information Technology'
  ].join('\n') }, jd);
  assert.equal(relevantWork.education.status, 'equivalent_experience');
  assert.ok(relevantWork.education.evidence.some(item => item.section === 'experience' && /React features/.test(item.quote)));
  assert.ok(!relevantWork.education.evidence.some(item => /5 years of experience/.test(item.quote)));
});

test('conflicting explicit experience durations are flagged and score conservatively', () => {
  const result = analyzeCandidate({ text: '3 years of experience. Earlier summary: 6 years of experience. React.' }, '5+ years experience with React.');
  assert.equal(result.experience.status, 'conflicting_evidence');
  assert.equal(result.experience.candidateYears, 3);
  assert.equal(result.experience.needsHumanReview, true);
  assert.ok(result.experience.points <= 3 / 5);
  assert.ok(result.experience.reviewFlags[0].includes('lowest stated duration'));
});

test('unscored responsibilities and soft skills report evidence without affecting weighted score', () => {
  const job = '5+ years experience with React. Collaborate with product and design, mentor teammates, improve product performance. Bachelor degree in Computer Science.';
  const base = analyzeCandidate({ text: '5 years of experience. React. Bachelor degree in Computer Science.' }, job);
  const extra = analyzeCandidate({ text: '5 years of experience. React. Bachelor degree in Computer Science. Partnered with product and design to improve performance.' }, job);
  assert.ok(base.unscoredRequirements.some(item => item.label === 'Mentoring' && item.status === 'not_evidenced'));
  assert.ok(extra.unscoredRequirements.some(item => item.label === 'Cross-functional collaboration' && item.status === 'evidenced' && item.evidence[0].lineStart > 0));
  assert.equal(base.score, extra.score);
  assert.equal(base.breakdown.unroundedScore, extra.breakdown.unroundedScore);
});\n
test('recognizes explicit degree and field evidence in an unsectioned resume header', () => {
  const resume = 'Maya Chen\\nSenior Product Engineer\\n8 years experience building React and TypeScript interfaces, Node.js services and SQL data products. Led a team of 5 engineers. Bachelor degree in Computer Science. Improved platform performance by 40%.';
  const jd = 'Senior Product Engineer\\nWe are looking for an engineer with 5+ years experience building user-facing products with React, TypeScript, Node.js and SQL. Bachelor degree in Computer Science or equivalent experience.';
  const result = analyzeCandidate({ name: 'Maya Chen', text: resume }, jd);
  assert.equal(result.education.status, 'exact');
  assert.equal(result.education.points, 1);
  assert.ok(result.education.evidence.some(item => /Bachelor degree in Computer Science/i.test(item.quote)));
});
