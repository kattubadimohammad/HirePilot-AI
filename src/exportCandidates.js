const headers = [
  'Candidate', 'Role', 'Scoring status', 'Scoring explanation', 'Weighted score (scored criteria only)', 'Unrounded weighted score',
  'Skills component %', 'Skills weighted points', 'Experience component %', 'Experience weighted points',
  'Education component %', 'Education weighted points', 'Unscored JD requirements', 'Unrecognised JD requirements', 'Status',
  'Exact/equivalent skills', 'Related evidence', 'Gaps', 'Original filename'
];

function quoteCsv(value) {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

export function buildCandidateCsv(candidates) {
  const rows = candidates.map(candidate => [
    candidate.displayName, candidate.role, candidate.scoringStatus, candidate.scoringMessage, candidate.score, candidate.breakdown.unroundedScore,
    candidate.breakdown.components.skills.percent, candidate.breakdown.components.skills.weightedContribution,
    candidate.breakdown.components.experience.percent, candidate.breakdown.components.experience.weightedContribution,
    candidate.breakdown.components.education.percent, candidate.breakdown.components.education.weightedContribution,
    (candidate.unscoredRequirements || []).map(item => `${item.label}: ${item.reason}`).join('; '),
    (candidate.requirements?.unrecognizedRequirements || []).map(item => `${item.category}: ${item.text}`).join('; '), candidate.status,
    (candidate.supportedSkills || []).join('; '), (candidate.relatedSkills || []).map(item => `${item.requirement} via ${item.relatedSkill}`).join('; '),
    (candidate.gaps || []).map(item => item.label).join('; '), candidate.filename
  ]);
  return [headers, ...rows].map(row => row.map(quoteCsv).join(',')).join('\n');
}
