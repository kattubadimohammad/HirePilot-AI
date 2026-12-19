import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import Database from 'better-sqlite3';
import { insertParsedResumes } from './ingest.js';
import { extractResumeProfile } from '../src/candidatePresentation.js';
import { extractResumeBatch } from './parser.js';
import { analyzeCandidate } from '../shared/matching.js';
import { buildCandidateCsv } from '../src/exportCandidates.js';

const seniorProductEngineerJD = 'Senior Product Engineer\n\nWe are looking for an engineer with 5+ years experience building user-facing products with React, TypeScript, Node.js and SQL. You will collaborate with product and design, mentor teammates, and improve product performance. Bachelor degree in Computer Science or equivalent experience.';

const samples = [
  { filename: 'synthetic-ananya-rao.pdf', candidate: 'Ananya Rao', role: 'FRONTEND DEVELOPER', years: '3 years' },
  { filename: 'synthetic-priya-sharma.pdf', candidate: 'Priya Sharma', role: 'SENIOR PRODUCT ENGINEER', years: '7 years' },
  { filename: 'synthetic-rahul-mehta.pdf', candidate: 'Rahul Mehta', role: 'FULL STACK ENGINEER', years: '5 years' }
];

test('distinct PDF uploads retain their own extracted text and candidate mapping', async () => {
  const files = await Promise.all(samples.map(async sample => ({
    originalname: sample.filename,
    mimetype: 'application/pdf',
    buffer: await readFile(new URL(`../test-resumes/${sample.filename}`, import.meta.url))
  })));
  const hashes = files.map(file => createHash('sha256').update(file.buffer).digest('hex'));
  assert.equal(new Set(hashes).size, 3, 'source PDF bytes must be distinct');

  const parsed = await extractResumeBatch(files);
  assert.equal(parsed.length, 3);
  assert.deepEqual(parsed.map(({ file }) => file.originalname), samples.map(s => s.filename));
  assert.equal(new Set(parsed.map(({ text }) => text)).size, 3, 'each PDF must produce distinct extracted text');

  for (let index = 0; index < samples.length; index++) {
    const { file, text } = parsed[index];
    const sample = samples[index];
    assert.equal(file.originalname, sample.filename);
    assert.ok(text.includes(sample.candidate), `${sample.filename} should extract ${sample.candidate}`);
    assert.deepEqual(extractResumeProfile(text), { displayName: sample.candidate, role: sample.role });
    assert.ok(text.includes(sample.years), `${sample.filename} should retain ${sample.years} experience`);
    for (const other of samples.filter((_, i) => i !== index)) {
      assert.ok(!text.includes(other.candidate), `${sample.filename} must not receive ${other.candidate}'s text`);
    }
  }

  const analyses = parsed.map(({ file, text }) => ({ file, result: analyzeCandidate({ filename: file.originalname, text }, seniorProductEngineerJD) }));
  const byName = Object.fromEntries(analyses.map(({ result }) => [extractResumeProfile(result.text).displayName, result]));
  const priya = byName['Priya Sharma'];
  const rahul = byName['Rahul Mehta'];
  const ananya = byName['Ananya Rao'];
  assert.deepEqual(priya.requirements.technicalSkills, ['React', 'TypeScript', 'Node.js', 'SQL']);
  assert.ok(!priya.requirements.technicalSkills.some(skill => ['Product', 'Looking', 'Building', 'Improve', 'Mentor', 'Performance'].includes(skill)));
  assert.equal(priya.experience.candidateYears, 7);
  assert.equal(priya.experience.status, 'meets_minimum');
  assert.equal(priya.education.status, 'exact');
  assert.match(priya.education.evidence[0].quote, /B\.S\. Computer Science/);
  assert.equal(priya.skillMatches.find(item => item.requirement === 'SQL').status, 'related');
  assert.equal(priya.skillMatches.find(item => item.requirement === 'SQL').relatedSkill, 'PostgreSQL');
  assert.equal(priya.skillMatches.find(item => item.requirement === 'SQL').points, 0.5);
  assert.equal(priya.skillMatches.find(item => item.requirement === 'SQL').evidence[0].quote.includes('PostgreSQL'), true);
  assert.equal(priya.breakdown.skills, 87.5);
  assert.deepEqual(priya.breakdown.components.skills, { fraction: 0.875, percent: 87.5, weight: 60, weightedContribution: 52.5 });
  assert.deepEqual(priya.breakdown.components.experience, { fraction: 1, percent: 100, weight: 25, weightedContribution: 25 });
  assert.deepEqual(priya.breakdown.components.education, { fraction: 1, percent: 100, weight: 15, weightedContribution: 15 });
  assert.equal(priya.breakdown.unroundedScore, 92.5);
  assert.equal(priya.score, 93);
  assert.equal(priya.education.points, 1, 'explicit CS degree receives full credit without relying on experience');
  assert.equal(rahul.experience.candidateYears, 5);
  assert.equal(rahul.experience.status, 'meets_minimum');
  assert.equal(priya.experience.points, rahul.experience.points, 'experience above the minimum is not penalized');
  assert.equal(rahul.education.status, 'equivalent_experience');
  assert.ok(rahul.education.evidence.length > 0);
  assert.ok(rahul.education.evidence.every(item => ['experience', 'projects'].includes(item.section)));
  assert.ok(rahul.education.evidence.some(item => /React|Node\.js|PostgreSQL|SQL/i.test(item.quote)));
  assert.ok(!rahul.education.evidence.some(item => /5 years of experience/i.test(item.quote)), 'duration alone must not establish education equivalence');
  assert.deepEqual(rahul.breakdown.components, {
    skills: { fraction: 1, percent: 100, weight: 60, weightedContribution: 60 },
    experience: { fraction: 1, percent: 100, weight: 25, weightedContribution: 25 },
    education: { fraction: 1, percent: 100, weight: 15, weightedContribution: 15 }
  });
  assert.equal(rahul.breakdown.unroundedScore, 100);
  assert.equal(rahul.score, 100);
  assert.equal(ananya.experience.candidateYears, 3);
  assert.equal(ananya.experience.status, 'below_minimum');
  assert.equal(ananya.experience.points, 3 / 5);
  assert.equal(ananya.education.status, 'related');
  assert.equal(ananya.education.points, 0.5);
  assert.match(ananya.education.evidence[0].quote, /B\.A\. Interactive Media Design/);
  assert.match(ananya.education.explanation, /Partial credit/);
  assert.equal(ananya.breakdown.skills, 50);
  assert.equal(ananya.breakdown.experience, 60);
  assert.equal(ananya.breakdown.education, 50);
  assert.deepEqual(ananya.breakdown.components, {
    skills: { fraction: 0.5, percent: 50, weight: 60, weightedContribution: 30 },
    experience: { fraction: 0.6, percent: 60, weight: 25, weightedContribution: 15 },
    education: { fraction: 0.5, percent: 50, weight: 15, weightedContribution: 7.5 }
  });
  assert.equal(ananya.breakdown.unroundedScore, 52.5);
  assert.equal(ananya.score, 53);
  assert.ok(ananya.gaps.some(gap => gap.reason === 'Not evidenced in resume'));
  for (const { result } of analyses) assert.deepEqual(result.breakdown.weights, { skills: 60, experience: 25, education: 15 });
  for (const { result } of analyses) {
    assert.ok(Array.isArray(result.unscoredRequirements));
    assert.ok(result.unscoredRequirements.length > 0);
    for (const item of result.unscoredRequirements) {
      assert.ok(['evidenced', 'not_evidenced'].includes(item.status));
      for (const proof of item.evidence) assert.ok(proof.lineStart > 0 && proof.lineEnd >= proof.lineStart);
    }
  }
  assert.equal(rahul.unscoredRequirements.find(item => item.label === 'Mentoring').status, 'not_evidenced');
  assert.equal(rahul.unscoredRequirements.find(item => item.label === 'Cross-functional collaboration').status, 'evidenced');
  for (const { result } of analyses) assert.equal(new Set(result.evidence.map(item => `${item.lineStart}:${item.lineEnd}:${item.quote}`)).size, result.evidence.length, 'aggregate evidence should not repeat identical snippets');
  const csv = buildCandidateCsv(analyses.map(({ result }) => ({ ...result, ...extractResumeProfile(result.text) })));
  assert.ok(csv.includes('"Scoring status","Scoring explanation","Weighted score (scored criteria only)"'));
  assert.ok(csv.includes('"Priya Sharma","SENIOR PRODUCT ENGINEER","scored","Score covers supported criteria only.","93","92.5"'));
  assert.ok(csv.includes('"SQL via PostgreSQL"'));
  assert.ok(csv.includes('"Rahul Mehta","FULL STACK ENGINEER","scored","Score covers supported criteria only.","100","100"'));
  assert.ok(csv.includes('"Ananya Rao","FRONTEND DEVELOPER","scored","Score covers supported criteria only.","53","52.5"'));

  const db = new Database(':memory:');
  try {
    db.exec('CREATE TABLE candidates (id INTEGER PRIMARY KEY, name TEXT, filename TEXT, text TEXT)');
    const { added, skipped } = insertParsedResumes(parsed, db.prepare('INSERT INTO candidates (name, filename, text) VALUES (?, ?, ?)'));
    const stored = db.prepare('SELECT id,name,filename,text FROM candidates ORDER BY id').all();
    assert.equal(skipped, 0);
    assert.equal(added.length, 3);
    for (let index = 0; index < samples.length; index++) {
      assert.equal(stored[index].filename, samples[index].filename);
      assert.ok(stored[index].text.includes(samples[index].candidate));
      assert.equal(added[index].filename, stored[index].filename);
    }
  } finally {
    db.close();
  }
});
