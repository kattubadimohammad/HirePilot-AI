const SKILL_CATALOG = [
  { name: 'React', aliases: ['react', 'react.js', 'reactjs'], related: ['React Native'] },
  { name: 'React Native', aliases: ['react native', 'react-native'], related: ['React'] },
  { name: 'TypeScript', aliases: ['typescript', 'type script'] },
  { name: 'JavaScript', aliases: ['javascript', 'java script', 'js'] },
  { name: 'Node.js', aliases: ['node.js', 'node js', 'nodejs'] },
  { name: 'SQL', aliases: ['sql', 'structured query language'], related: ['PostgreSQL', 'MySQL', 'SQLite', 'MariaDB'] },
  { name: 'PostgreSQL', aliases: ['postgresql', 'postgres', 'postgre sql'] },
  { name: 'MySQL', aliases: ['mysql', 'my sql'] },
  { name: 'SQLite', aliases: ['sqlite', 'sqlite3'] },
  { name: 'MariaDB', aliases: ['mariadb'] },
  { name: 'Python', aliases: ['python'] },
  { name: 'Java', aliases: ['java'] },
  { name: 'C++', aliases: ['c++'] },
  { name: 'C#', aliases: ['c#', 'c sharp'] },
  { name: 'AWS', aliases: ['aws', 'amazon web services'] },
  { name: 'Azure', aliases: ['azure', 'microsoft azure'] },
  { name: 'Google Cloud', aliases: ['google cloud', 'gcp'] },
  { name: 'Express', aliases: ['express', 'express.js', 'expressjs'] },
  { name: 'GraphQL', aliases: ['graphql', 'graph ql'] },
  { name: 'Redis', aliases: ['redis'] },
  { name: 'Docker', aliases: ['docker'] },
  { name: 'Kubernetes', aliases: ['kubernetes', 'k8s'] },
  { name: 'Terraform', aliases: ['terraform'] },
  { name: 'REST APIs', aliases: ['rest api', 'rest apis', 'restful api', 'restful apis'] },
  { name: 'OAuth', aliases: ['oauth', 'oauth2', 'oauth 2'] },
  { name: 'Jest', aliases: ['jest'] },
  { name: 'Playwright', aliases: ['playwright'] },
  { name: 'Cypress', aliases: ['cypress'] },
  { name: 'HTML', aliases: ['html', 'html5'] },
  { name: 'CSS', aliases: ['css', 'css3'] },
  { name: 'CSS Modules', aliases: ['css modules'] },
  { name: 'Figma', aliases: ['figma'] },
  { name: 'Storybook', aliases: ['storybook'] },
  { name: 'Vitest', aliases: ['vitest'] },
  { name: 'Accessibility', aliases: ['accessibility', 'web accessibility', 'wcag accessibility'] },
  { name: 'System Design', aliases: ['system design'] },
  { name: 'Machine Learning', aliases: ['machine learning', 'ml'] },
  { name: 'Data Analysis', aliases: ['data analysis', 'data analytics'] },
  { name: 'Data Engineering', aliases: ['data engineering'] },
  { name: 'Data Visualization', aliases: ['data visualization'] },
  { name: 'CI/CD', aliases: ['ci/cd', 'continuous integration', 'continuous delivery'] },
  { name: 'Git', aliases: ['git'] },
  { name: 'GitHub Actions', aliases: ['github actions'] },
  { name: 'Linux', aliases: ['linux'] },
  { name: 'Relational Databases', aliases: ['relational database', 'relational databases'], related: ['PostgreSQL', 'MySQL', 'SQLite', 'MariaDB'] },
  { name: 'Product Experimentation', aliases: ['product experimentation'] },
  { name: 'Product Analytics', aliases: ['product analytics'] }
];

const STOP_WORDS = new Set(`
a an the and or but if then else when at by for from in into of on onto to with within without is am are was were be been being
do does did doing have has had having can could may might must shall should will would this that these those it its they them
their we our you your yours i me my he she him her as not no nor so than too very also just about above after again against
all any both each few more most other some such only own same through until up down out over under further once here there
where why how what which who whom whose while because before between during per via using use used uses plus including include
experience experiences year years role job position candidate requirement requirements responsibilities responsibility work
working team teams strong ability able required preferred etc looking building improve improving collaborate mentoring mentor
teammates performance
`.trim().split(/\s+/));

const GENERIC_WORDS = new Set(`
product products engineer engineering developer development senior junior lead principal manager management software application
applications app apps web website websites system systems solution solutions platform platforms business digital technical technology
technologies professional professionals candidate candidates role roles job jobs title titles company companies organization
organizations environment environments excellent great good highly responsible requirement requirements preferred capable
knowledge skill skills familiar proficient expertise related relevant successful success tools tool
`.trim().split(/\s+/));

const TOKEN_RE = /c\+\+|c#|ci\/cd|[\p{L}\p{N}]+(?:[.+#/-][\p{L}\p{N}+#-]+)*/giu;
const NUMBER_WORD_PATTERN = '(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|thirty(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|forty(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|fifty(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|sixty(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|seventy(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|eighty(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|ninety(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?)';
const DURATION_AMOUNT_PATTERN = `(?:\\d+(?:\\.\\d+)?|${NUMBER_WORD_PATTERN})`;
const SKILL_FIELDS = [
  { name: 'computer science', aliases: ['computer science', 'computer sciences'] },
  { name: 'information technology', aliases: ['information technology'] },
  { name: 'software engineering', aliases: ['software engineering'] },
  { name: 'interactive media design', aliases: ['interactive media design'] },
  { name: 'data science', aliases: ['data science'] }
];
const DEGREE_PATTERNS = [
  { level: 'doctorate', pattern: /\b(?:ph\.?d\.?|doctorate|doctoral degree)\b/i },
  { level: 'master', pattern: /\b(?:master(?:'s)?|m\.?s\.?|m\.?a\.?|m\.?tech\.?|mba)\b/i },
  { level: 'bachelor', pattern: /\b(?:bachelor(?:'s)?|b\.?s\.?|b\.?a\.?|b\.?tech\.?|b\.?e\.?|b\.?eng\.?)\b/i },
  { level: 'associate', pattern: /\b(?:associate(?:'s)? degree|a\.?a\.?|a\.?s\.?)\b/i }
];

export function tokenize(text = '') {
  const normalized = String(text).toLowerCase()
    .replace(/\bnode\s*\.?\s*js\b/g, 'node.js')
    .replace(/\bnodejs\b/g, 'node.js')
    .replace(/\btype\s*script\b/g, 'typescript')
    .replace(/\bjava\s*script\b/g, 'javascript')
    .replace(/\bpostgre\s*sql\b/g, 'postgresql')
    .replace(/\bpostgres(?:ql)?\b/g, 'postgresql')
    .replace(/\bmy\s*sql\b/g, 'mysql')
    .replace(/\bci\s*\/\s*cd\b/g, 'ci/cd');
  return normalized.match(TOKEN_RE) || [];
}

function containsTokenSequence(text, phrase) {
  const haystack = tokenize(text);
  const needle = tokenize(phrase);
  if (!needle.length) return false;
  for (let start = 0; start <= haystack.length - needle.length; start++) {
    if (needle.every((token, offset) => haystack[start + offset] === token)) return true;
  }
  return false;
}

export function hasKeyword(text = '', keyword = '') {
  return containsTokenSequence(text, keyword);
}

export function extractKeywords(text = '') {
  return SKILL_CATALOG.filter(skill => skill.aliases.some(alias => hasKeyword(text, alias))).map(skill => skill.name);
}

function parseDurationAmount(value) {
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric;
  const words = value.toLowerCase().replaceAll('-', ' ').split(/\s+/);
  const units = new Map('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((word, index) => [word, index]));
  const tens = new Map([['twenty', 20], ['thirty', 30], ['forty', 40], ['fifty', 50], ['sixty', 60], ['seventy', 70], ['eighty', 80], ['ninety', 90]]);
  if (words.length === 1) return units.get(words[0]) ?? tens.get(words[0]) ?? null;
  if (words.length === 2 && tens.has(words[0]) && units.has(words[1]) && units.get(words[1]) > 0 && units.get(words[1]) < 10) {
    return tens.get(words[0]) + units.get(words[1]);
  }
  return null;
}

function extractMinimumYears(text = '') {
  const expression = new RegExp(`\\b(${DURATION_AMOUNT_PATTERN})\\s*\\+?\\s*(?:years?|yrs?)(?:[’']?)\\s+(?:(?:of|in)\\s+)?(?:(?:professional|relevant|industry|work)\\s+)?experience\\b`, 'i');
  const match = String(text).match(expression);
  return match ? parseDurationAmount(match[1]) : null;
}

function extractDegreeLevel(text = '') {
  return DEGREE_PATTERNS.find(item => item.pattern.test(text))?.level || null;
}

function extractEducationFields(text = '') {
  return SKILL_FIELDS.filter(field => field.aliases.some(alias => hasKeyword(text, alias))).map(field => field.name);
}

function extractResponsibilities(job) {
  const found = [];
  if (/\bcollaborat\w*\b.{0,55}\b(?:product|design|engineering|cross-functional)\b/i.test(job)) found.push('Cross-functional collaboration');
  if (/\bmentor\w*\b.{0,45}\b(?:teammates|team members|engineers|colleagues)\b/i.test(job)) found.push('Mentoring teammates');
  if (/\b(?:improv\w*|optimiz\w*)\b.{0,40}\b(?:product|system|application|platform)\s+performance\b/i.test(job)) found.push('Performance improvement');
  if (/\bbuild\w*\b.{0,35}\b(?:user-facing|customer-facing)\b/i.test(job)) found.push('User-facing product development');
  return [...new Set(found)];
}

function extractSoftSkills(job) {
  const found = [];
  if (/\bcollaborat\w*\b|\bcollaboration\b/i.test(job)) found.push('Collaboration');
  if (/\bmentor\w*\b|\bmentorship\b/i.test(job)) found.push('Mentoring');
  if (/\bleadership\b|\blead\s+(?:a|the|an)\s+team\b/i.test(job)) found.push('Leadership');
  if (/\bcommunication\b|\bcommunicat\w*\b/i.test(job)) found.push('Communication');
  if (/\bproblem[- ]solving\b/i.test(job)) found.push('Problem solving');
  return [...new Set(found)];
}

function splitRequirementList(value) {
  return value.split(/,|\s+(?:and|or)\s+|\s*&\s*/i)
    .map(part => part.replace(/^[\s:–—-]+|[\s.!?:;–—-]+$/g, '').trim())
    .filter(Boolean);
}

function knownSkillMention(value) {
  return SKILL_CATALOG.some(skill => skill.aliases.some(alias => hasKeyword(value, alias)));
}

function knownEducationFieldMention(value) {
  return SKILL_FIELDS.some(field => field.aliases.some(alias => hasKeyword(value, alias)));
}

function extractUnrecognizedDegreeFields(job) {
  const expressions = [
    /\b(?:bachelor|master|associate|doctorate)(?:'s)?(?:\s+degree)?\s+in\s+([^.;\n]+)/gi,
    /\bdegree\s+in\s+([^.;\n]+)/gi,
    /\b(?:bachelor|master|associate|doctorate)(?:'s)?\s+of\s+[\p{L}-]+\s+in\s+([^.;\n]+)/giu
  ];
  const found = [];
  for (const expression of expressions) {
    for (const match of String(job).matchAll(expression)) {
      const fieldList = match[1].split(/\s+or\s+(?:equivalent|similar)\b/i)[0];
      for (const field of splitRequirementList(fieldList)) {
        if (/^(?:equivalent experience|professional experience)$/i.test(field) || knownEducationFieldMention(field)) continue;
        found.push(field);
      }
    }
  }
  return [...new Set(found)];
}

function extractUnrecognizedRequirements(job, knownRequirements, unrecognizedDegreeFields) {
  const found = [];
  const seen = new Set();
  const add = (category, value) => {
    const text = String(value).replace(/\s+/g, ' ').trim().replace(/[.!?;,:]+$/g, '');
    const key = `${category}:${text.toLowerCase()}`;
    if (text && !seen.has(key)) { seen.add(key); found.push({ category, text }); }
  };

  const skillCues = /\b(?:experience\s+(?:with|in)|skills?\s+(?:in|with)|proficien(?:cy|t)\s+(?:in|with)|familiar(?:ity)?\s+with|knowledge\s+of|expertise\s+in|working\s+knowledge\s+of|hands-on\s+(?:experience\s+)?with|must\s+know|tools?\s+(?:include|such\s+as)|using)\s+([^.;\n]+)/gi;
  for (const match of String(job).matchAll(skillCues)) {
    for (const phrase of splitRequirementList(match[1])) {
      const cleaned = phrase.replace(/^(?:a|an|the)\s+/i, '').replace(/\s+(?:required|preferred|desired)$/i, '').trim();
      if (cleaned && !knownSkillMention(cleaned)) add('skill or tool', cleaned);
    }
  }

  for (const field of unrecognizedDegreeFields) add('education field', field);

  const jobRequirements = String(job).split(/(?<=[.!?;])\s+|[\r\n]+/).map(sentence => sentence.trim()).filter(Boolean);
  const hasKnownRequirement = sentence =>
    knownRequirements.technicalSkills.some(skill => {
      const definition = SKILL_CATALOG.find(item => item.name === skill);
      return definition.aliases.some(alias => hasKeyword(sentence, alias));
    }) || extractMinimumYears(sentence) !== null || extractDegreeLevel(sentence) !== null ||
    extractEducationFields(sentence).length > 0 || extractResponsibilities(sentence).length > 0 || extractSoftSkills(sentence).length > 0;
  const requirementSignal = /\b(?:must|required|requirement|experience|proficien(?:cy|t)|knowledge|familiar|ability|degree|responsibilit(?:y|ies)|you will|expected to)\b/i;

  for (const sentence of jobRequirements) {
    if (!requirementSignal.test(sentence) || hasKnownRequirement(sentence)) continue;
    const alreadyDetailed = found.some(item => hasKeyword(sentence, item.text));
    if (!alreadyDetailed) add('unparsed requirement', sentence);
  }
  return found;
}

export function extractJobRequirements(job = '') {
  const technicalSkills = SKILL_CATALOG.filter(skill => skill.aliases.some(alias => hasKeyword(job, alias))).map(skill => skill.name);
  if (hasKeyword(job, 'React Native')) {
    const index = technicalSkills.indexOf('React');
    if (index >= 0) technicalSkills.splice(index, 1);
  }
  const educationFields = extractEducationFields(job);
  const educationDegreeLevel = extractDegreeLevel(job);
  const unrecognizedDegreeFields = extractUnrecognizedDegreeFields(job);
  const parsedRequirements = {
    technicalSkills,
    experience: { minimumYears: extractMinimumYears(job) },
    education: {
      degreeLevel: educationDegreeLevel,
      fields: educationFields,
      unrecognizedFields: unrecognizedDegreeFields,
      allowsEquivalentExperience: /equivalent\s+(?:professional\s+)?experience/i.test(job)
    },
    responsibilities: extractResponsibilities(job),
    softSkills: extractSoftSkills(job)
  };
  return {
    ...parsedRequirements,
    unrecognizedRequirements: extractUnrecognizedRequirements(job, parsedRequirements, unrecognizedDegreeFields)
  };
}

function sentencesWithLines(text = '') {
  const result = [];
  let section = 'header';
  let current = '';
  let lineStart = 0;
  let lineEnd = 0;
  const flush = () => {
    const quote = current.replace(/\s+/g, ' ').trim().replace(/^[-\u2022]\s*/, '');
    if (quote) result.push({ quote, lineStart, lineEnd, section });
    current = '';
  };
  String(text).split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const heading = line.toUpperCase().replace(/:$/, '');
    const nextSection = /^(PROFESSIONAL )?SUMMARY$/.test(heading) ? 'summary'
      : /^(CORE |TECHNICAL )?SKILLS$/.test(heading) ? 'skills'
      : /^(PROFESSIONAL |WORK )?EXPERIENCE$/.test(heading) ? 'experience'
      : /^(SELECTED )?PROJECTS$/.test(heading) ? 'projects'
      : /^(EDUCATION|CERTIFICATIONS?)$/.test(heading) ? 'education' : null;
    if (nextSection) { flush(); section = nextSection; return; }
    if (/^[-\u2022]\s*/.test(line)) flush();
    if (section === 'experience' && line.includes('|') && !/^[-\u2022]\s*/.test(line)) { flush(); return; }
    if (!current) lineStart = index + 1;
    lineEnd = index + 1;
    current += `${current ? ' ' : ''}${line}`;
    if (/[.!?]["')\]]*$/.test(line)) flush();
  });
  flush();
  return result;
}

function buildEvidenceForAliases(text, aliases, limit = 3) {
  const sentences = sentencesWithLines(text).flatMap(sentence => {
    const matchedAliases = aliases.filter(alias => hasKeyword(sentence.quote, alias));
    if (!matchedAliases.length || /@|\b(?:phone|email|linkedin|github|portfolio)\b/i.test(sentence.quote)) return [];
    const priority = sentence.section === 'experience' || sentence.section === 'projects' ? 0
      : sentence.section === 'summary' ? 1
      : sentence.section === 'skills' ? 2
      : sentence.section === 'education' ? 0 : 3;
    return [{ ...sentence, matchedAliases, priority }];
  }).sort((a, b) => a.priority - b.priority || a.lineStart - b.lineStart);
  const selected = [];
  const seen = new Set();
  for (const sentence of sentences) {
    const key = sentence.quote.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push({ lineStart: sentence.lineStart, lineEnd: sentence.lineEnd, quote: sentence.quote, terms: sentence.matchedAliases });
    if (selected.length >= limit) break;
  }
  return selected;
}

export function buildResumeEvidence(text = '', matchedTerms = [], limit = 8) {
  const aliases = matchedTerms.flatMap(term => {
    const skill = SKILL_CATALOG.find(entry => entry.name.toLowerCase() === term.toLowerCase());
    return skill ? skill.aliases : [term];
  });
  return buildEvidenceForAliases(text, aliases, limit).map(item => ({
    ...item,
    terms: item.terms.map(alias => SKILL_CATALOG.find(skill => skill.aliases.some(value => hasKeyword(value, alias)))?.name || alias)
  }));
}

function evaluateSkill(requirement, text) {
  const definition = SKILL_CATALOG.find(skill => skill.name === requirement);
  const exactAlias = definition.aliases.find(alias => hasKeyword(text, alias));
  if (exactAlias) {
    const evidence = buildEvidenceForAliases(text, [exactAlias], 3);
    if (evidence.length) {
      const status = hasKeyword(text, requirement) ? 'exact' : 'equivalent';
      return { requirement, status, points: 1, evidence, explanation: 'Exact or normalized equivalent qualification term found in resume.' };
    }
  }
  for (const relatedSkill of definition.related || []) {
    const relatedDefinition = SKILL_CATALOG.find(skill => skill.name === relatedSkill);
    const alias = relatedDefinition?.aliases.find(candidateAlias => hasKeyword(text, candidateAlias));
    if (alias) {
      const evidence = buildEvidenceForAliases(text, [alias], 3);
      if (evidence.length) return { requirement, status: 'related', points: 0.5, relatedSkill, evidence, explanation: `Partial related-skill credit (0.5): ${relatedSkill} is catalogued as related to ${requirement}, not as an exact match.` };
    }
  }
  return { requirement, status: 'missing', points: 0, evidence: [] };
}

function explicitExperience(text) {
  const evidence = [];
  const values = [];
  const durationPattern = new RegExp(`\\b(${DURATION_AMOUNT_PATTERN})\\s*\\+?\\s*(?:years?|yrs?)(?:[’']?)\\s+(?:(?:of|in)\\s+)?(?:(?:professional|relevant|industry|work)\\s+)?experience\\b`, 'gi');
  for (const sentence of sentencesWithLines(text)) {
    const matches = [...sentence.quote.matchAll(durationPattern)].map(match => parseDurationAmount(match[1])).filter(Number.isFinite);
    if (!matches.length) continue;
    values.push(...matches);
    evidence.push({ ...sentence, terms: ['experience'], years: matches, conflicting: new Set(matches).size > 1 });
  }
  const distinctValues = [...new Set(values.filter(Number.isFinite))];
  return { years: distinctValues.length ? Math.min(...distinctValues) : null, values: distinctValues, conflicting: distinctValues.length > 1, evidence };
}

function uniqueEvidence(items) {
  const seen = new Set();
  return items.filter(item => {
    const key = `${item.lineStart}:${item.lineEnd}:${item.quote.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function equivalentWorkEvidence(text, skillMatches) {
  const validLines = new Set(skillMatches.filter(match => match.status !== 'missing').flatMap(match => match.evidence.map(item => `${item.lineStart}:${item.lineEnd}`)));
  const workEvidence = sentencesWithLines(text).filter(sentence => sentence.section === 'experience' || sentence.section === 'projects')
    .filter(sentence => validLines.has(`${sentence.lineStart}:${sentence.lineEnd}`))
    .map(sentence => ({ ...sentence, terms: skillMatches.filter(match => match.status !== 'missing' && match.evidence.some(item => item.lineStart === sentence.lineStart && item.lineEnd === sentence.lineEnd)).map(match => match.requirement) }));
  return uniqueEvidence(workEvidence).slice(0, 4);
}

function evaluateEducation(text, requested, experience, equivalentEvidence) {
  if (!requested.degreeLevel && !requested.fields.length) return { status: 'not_required', points: 0.5, evidence: [], missing: [] };
  // Degree statements are sometimes placed in the resume header or summary instead of a formal EDUCATION section.\n  // Accept only sentences with an explicit degree-level term, preserving the source line as evidence.\n  const entries = sentencesWithLines(text).filter(sentence =>\n    sentence.section === 'education' || /\\b(?:bachelor|master|associate|doctorate|ph\\.?d\\.?|doctoral degree)\\b/i.test(sentence.quote)\n  );
  const degreeEntries = entries.map(entry => ({ ...entry, level: extractDegreeLevel(entry.quote), fields: extractEducationFields(entry.quote) })).filter(entry => entry.level);
  const requiredRank = { associate: 1, bachelor: 2, master: 3, doctorate: 4 };
  for (const entry of degreeEntries) {
    const levelMatches = !requested.degreeLevel || requiredRank[entry.level] >= requiredRank[requested.degreeLevel];
    const fieldMatches = !requested.fields.length || requested.fields.some(field => entry.fields.includes(field));
    if (levelMatches && fieldMatches) return { status: 'exact', points: 1, evidence: [{ ...entry, terms: [entry.level, ...entry.fields] }], missing: [], explanation: 'The stated degree level and field match the JD requirement.' };
  }
  if (requested.allowsEquivalentExperience && requested.experienceMinimumYears !== null && experience.years !== null && experience.years >= requested.experienceMinimumYears && !experience.conflicting && equivalentEvidence.length > 0) {
    return { status: 'equivalent_experience', points: 1, evidence: equivalentEvidence, missing: [], explanation: 'Relevant technical work evidence is shown below; stated years alone do not qualify.' };
  }
  const relatedEntry = degreeEntries.find(entry => !requested.degreeLevel || requiredRank[entry.level] >= requiredRank[requested.degreeLevel]);
  if (relatedEntry) {
    const fieldGaps = requested.fields.filter(field => !relatedEntry.fields.includes(field)).map(field => ({ requirement: field, label: `${field} field`, reason: 'Not evidenced in resume' }));
    return { status: 'related', points: 0.5, evidence: [{ ...relatedEntry, terms: [relatedEntry.level, ...relatedEntry.fields] }], missing: fieldGaps.length ? fieldGaps : [{ requirement: requested.degreeLevel, label: `${requested.degreeLevel} degree`, reason: 'Not evidenced in resume' }], explanation: 'Partial credit: the required degree level is evidenced, but the requested field is not evidenced in the resume.' };
  }
  return { status: 'missing', points: 0, evidence: [], missing: [{ requirement: requested.fields.join(', ') || requested.degreeLevel, label: [requested.degreeLevel, ...requested.fields].filter(Boolean).join(' in '), reason: 'Not evidenced in resume' }], explanation: 'No matching degree or relevant work evidence for the JD alternative was found.' };
}

const UNSCORED_EVIDENCE_PATTERNS = {
  'Cross-functional collaboration': /\b(?:collaborat\w*|partnered|worked with|cross-functional)\b/i,
  'Mentoring teammates': /\b(?:mentor\w*|coach(?:ed|ing)?|guided|developed teammates)\b/i,
  'Performance improvement': /\b(?:improv\w*|optim(?:ize|ized|izing)|reduc\w*|cut .* (?:latency|time|response)|performance)\b/i,
  'User-facing product development': /\b(?:user-facing|customer-facing|consumer (?:web )?(?:app|application|product)|customer workflows|user interfaces|customer experiences)\b/i,
  Collaboration: /\b(?:collaborat\w*|partnered|worked with|cross-functional)\b/i,
  Mentoring: /\b(?:mentor\w*|coach(?:ed|ing)?|guided|developed teammates)\b/i
};

function evaluateUnscoredRequirements(text, requirements) {
  const sentences = sentencesWithLines(text);
  const evaluate = (category, labels) => labels.map(label => {
    const pattern = UNSCORED_EVIDENCE_PATTERNS[label];
    const evidence = pattern ? sentences.filter(sentence => pattern.test(sentence.quote)).map(sentence => ({ ...sentence, terms: [] })) : [];
    return { category, label, status: evidence.length ? 'evidenced' : 'not_evidenced', reason: evidence.length ? 'Evidence found in resume' : 'Not evidenced in resume', evidence: uniqueEvidence(evidence).slice(0, 2) };
  });
  return [...evaluate('Responsibilities', requirements.responsibilities), ...evaluate('Soft skills', requirements.softSkills)];
}

export function analyzeCandidate(candidate, job, config = { skills: 60, experience: 25, education: 15 }) {
  const text = candidate.text || '';
  const requirements = extractJobRequirements(job);
  const skillMatches = requirements.technicalSkills.map(skill => evaluateSkill(skill, text));
  const experienceEvidence = explicitExperience(text);
  const minimumYears = requirements.experience.minimumYears;
  const experience = minimumYears === null
    ? { minimumYears: null, candidateYears: experienceEvidence.years, status: 'not_required', points: 0.5, evidence: experienceEvidence.evidence, message: 'No minimum stated; neutral score.' }
    : experienceEvidence.conflicting
      ? { minimumYears, candidateYears: experienceEvidence.years, statedDurations: experienceEvidence.values, status: 'conflicting_evidence', points: Math.min(experienceEvidence.years / minimumYears, 1), evidence: experienceEvidence.evidence, needsHumanReview: true, reviewFlags: ['Conflicting explicit experience-duration statements; score uses the lowest stated duration pending review.'], message: `Conflicting durations stated; lowest is ${experienceEvidence.years} years against ${minimumYears}+ years. Human review required.` }
    : experienceEvidence.years === null
      ? { minimumYears, candidateYears: null, status: 'not_evidenced', points: 0, evidence: [], message: 'Experience duration not evidenced in resume.' }
      : { minimumYears, candidateYears: experienceEvidence.years, status: experienceEvidence.years >= minimumYears ? 'meets_minimum' : 'below_minimum', points: Math.min(experienceEvidence.years / minimumYears, 1), evidence: experienceEvidence.evidence, message: experienceEvidence.years >= minimumYears ? `${experienceEvidence.years} years stated; meets ${minimumYears}+ year minimum.` : `${experienceEvidence.years} years stated; below ${minimumYears}+ year minimum.` };
  const equivalentEvidence = equivalentWorkEvidence(text, skillMatches);
  const education = evaluateEducation(text, { ...requirements.education, experienceMinimumYears: minimumYears }, experienceEvidence, equivalentEvidence);
  const skillPoints = skillMatches.length ? skillMatches.reduce((sum, item) => sum + item.points, 0) / skillMatches.length : null;
  const activeCriteria = {
    skills: skillMatches.length > 0,
    experience: minimumYears !== null,
    education: Boolean(requirements.education.degreeLevel || requirements.education.fields.length)
  };
  const weights = { skills: config.skills, experience: config.experience, education: config.education };
  const totalWeight = Object.keys(weights).reduce((sum, key) => sum + (activeCriteria[key] ? weights[key] : 0), 0);
  const componentValues = { skills: skillPoints, experience: activeCriteria.experience ? experience.points : null, education: activeCriteria.education ? education.points : null };
  const weightedContributions = Object.fromEntries(Object.entries(componentValues).map(([key, value]) => [key, value === null ? null : totalWeight ? value * weights[key] / totalWeight * 100 : null]));
  const unroundedScore = Object.values(weightedContributions).reduce((sum, value) => sum + value, 0);
  const blankResume = !String(text).trim();
  const blankJob = !String(job || '').trim();
  const hasCriteria = totalWeight > 0;
  const score = blankResume || blankJob || !hasCriteria ? null : Math.round(unroundedScore);
  const scoringStatus = score === null ? 'unscored' : requirements.unrecognizedRequirements.length ? 'partial' : 'scored';
  const scoringMessage = blankResume ? 'Not scored: resume text is blank.'
    : blankJob ? 'Not scored: job description is blank.'
      : !hasCriteria ? 'Not scored: no supported scoring criteria were identified.'
        : requirements.unrecognizedRequirements.length ? 'Partial score: some job requirements could not be parsed and were not scored.' : 'Score covers supported criteria only.';
  const gaps = [
    ...skillMatches.filter(item => item.status === 'missing').map(item => ({ requirement: item.requirement, label: item.requirement, reason: 'Not evidenced in resume' })),
    ...education.missing
  ];
  const relatedSkills = skillMatches.filter(item => item.status === 'related');
  const evidence = uniqueEvidence([...skillMatches.flatMap(item => item.evidence), ...experience.evidence, ...education.evidence]);
  const unscoredRequirements = evaluateUnscoredRequirements(text, requirements);
  return {
    ...candidate,
    score,
    scoringStatus,
    scoringMessage,
    requirements,
    skillMatches,
    skills: skillMatches.filter(item => item.status === 'exact' || item.status === 'equivalent').map(item => item.requirement),
    supportedSkills: skillMatches.filter(item => item.status === 'exact' || item.status === 'equivalent').map(item => item.requirement),
    relatedSkills,
    missing: gaps,
    gaps,
    experience,
    education,
    unscoredRequirements,
    evidence,
    breakdown: {
      skills: skillPoints === null ? null : skillPoints * 100,
      experience: componentValues.experience === null ? null : componentValues.experience * 100,
      education: componentValues.education === null ? null : componentValues.education * 100,
      weights,
      components: Object.fromEntries(Object.entries(componentValues).map(([key, value]) => [key, { fraction: value, percent: value === null ? null : value * 100, weight: activeCriteria[key] ? weights[key] : 0, weightedContribution: weightedContributions[key] }])),
      unroundedScore,
      activeCriteria,
      rounding: 'Final score is rounded to the nearest whole percent.'
    }
  };
}

export function rankCandidates(candidates, jd, config) {
  return candidates.map(candidate => analyzeCandidate(candidate, jd, config)).sort((a, b) => {
    if (a.score === null && b.score !== null) return 1;
    if (b.score === null && a.score !== null) return -1;
    if (a.score !== b.score) return (b.score ?? 0) - (a.score ?? 0);
    return String(a.id ?? a.filename ?? a.displayName ?? '').localeCompare(String(b.id ?? b.filename ?? b.displayName ?? ''));
  });
}
