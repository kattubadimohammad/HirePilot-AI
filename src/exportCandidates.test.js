import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCandidateCsv } from './exportCandidates.js';

test('candidate CSV quotes delimiter and quote characters and includes scoring detail', () => {
  const row = {
    displayName: 'Lee, "Morgan"', role: 'Engineer', score: 93, status: 'Review', scoringStatus: 'scored', scoringMessage: 'Supported criteria only', filename: 'resume,final.pdf',
    breakdown: {
      unroundedScore: 92.5,
      components: {
        skills: { percent: 87.5, weightedContribution: 52.5 },
        experience: { percent: 100, weightedContribution: 25 },
        education: { percent: 100, weightedContribution: 15 }
      }
    },
    unscoredRequirements: [{ label: 'Mentoring', reason: 'Not evidenced in resume' }],
    requirements: { unrecognizedRequirements: [{ category: 'skill or tool', text: 'Kubernetes' }] },
    supportedSkills: ['React'], relatedSkills: [{ requirement: 'SQL', relatedSkill: 'PostgreSQL' }], gaps: []
  };
  const csv = buildCandidateCsv([row]);
  assert.ok(csv.includes('"Lee, ""Morgan""","Engineer","scored","Supported criteria only","93","92.5"'));
  assert.ok(csv.includes('"resume,final.pdf"'));
  assert.ok(csv.includes('"Mentoring: Not evidenced in resume"'));
  assert.ok(csv.includes('"skill or tool: Kubernetes"'));
  assert.ok(csv.includes('"SQL via PostgreSQL"'));
});
