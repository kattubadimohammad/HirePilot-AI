export { buildResumeEvidence } from '../shared/matching.js';

const SECTION_HEADERS = new Set([
  'PROFESSIONAL SUMMARY', 'SUMMARY', 'CORE SKILLS', 'SKILLS', 'TECHNICAL SKILLS',
  'PROFESSIONAL EXPERIENCE', 'WORK EXPERIENCE', 'EXPERIENCE', 'EDUCATION',
  'SELECTED PROJECTS', 'PROJECTS', 'CERTIFICATIONS'
]);

function cleanLines(text = '') {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

function isContactLine(line) {
  return /@|\b(?:phone|email|linkedin|github|portfolio)\b|\+?\d[\d ()-]{7,}/i.test(line);
}

function isNameLine(line) {
  const words = line.split(/\s+/);
  return words.length >= 2 && words.length <= 4 && words.every(word => /^[A-Z][a-z]+(?:['-][A-Z]?[a-z]+)*\.?$/.test(word));
}

export function extractResumeProfile(text = '') {
  const lines = cleanLines(text);
  const syntheticBanner = /^synthetic sample\b/i;
  const nameIndex = lines.findIndex((line, index) => index < 12 && !syntheticBanner.test(line) && isNameLine(line));
  const displayName = nameIndex >= 0 ? lines[nameIndex] : 'Name not found in resume';
  let role = 'Role not stated in resume';
  if (nameIndex >= 0) {
    for (const line of lines.slice(nameIndex + 1, nameIndex + 5)) {
      if (isContactLine(line) || SECTION_HEADERS.has(line.toUpperCase())) continue;
      // Job titles are often title-cased, so do not reject a role merely because it resembles a name.\n      if (line.length <= 90) {
        role = line;
        break;
      }
    }
  }
  return { displayName, role };
}

export function splitHighlightedText(text = '', terms = []) {
  const escaped = [...new Set(terms)].sort((a, b) => b.length - a.length).map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!escaped.length) return [{ text, matched: false }];
  const matcher = new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped.join('|')})(?=$|[^\\p{L}\\p{N}])`, 'giu');
  const parts = [];
  let cursor = 0;
  for (const match of text.matchAll(matcher)) {
    const leading = match[1] || '';
    const start = match.index + leading.length;
    if (start > cursor) parts.push({ text: text.slice(cursor, start), matched: false });
    parts.push({ text: match[2], matched: true });
    cursor = start + match[2].length;
    matcher.lastIndex = cursor;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), matched: false });
  return parts.length ? parts : [{ text, matched: false }];
}
