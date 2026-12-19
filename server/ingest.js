import { createHash } from 'node:crypto';

export function prepareParsedResumes(parsedResumes, existingHashes = new Set()) {
  const seen = new Set(existingHashes);
  const prepared = [];
  let skipped = 0;
  for (const { file, text, name: suppliedName, status: suppliedStatus } of parsedResumes) {
    const normalizedText = text.trim();
    const contentHash = createHash('sha256').update(normalizedText).digest('hex');
    if (normalizedText.length < 30 || seen.has(contentHash)) {
      skipped++;
      continue;
    }
    const base = file.originalname.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const name = suppliedName || text.match(/(?:name\s*[:\-]\s*)([A-Z][\w' -]{2,45})/i)?.[1]?.trim() || base;
    prepared.push({
      name: name.slice(0, 80),
      filename: file.originalname.slice(0, 200),
      text: text.slice(0, 60000),
      status: ['Review', 'Shortlisted', 'Passed'].includes(suppliedStatus) ? suppliedStatus : 'Review',
      contentHash
    });
    seen.add(contentHash);
  }
  return { prepared, skipped };
}

// Kept for existing consumers; application writes go through the async repository.
export function insertParsedResumes(parsedResumes, insert, existingTexts = []) {
  const hashes = new Set(existingTexts.map(text => createHash('sha256').update(String(text).trim()).digest('hex')));
  const { prepared, skipped } = prepareParsedResumes(parsedResumes, hashes);
  const added = prepared.map(({ name, filename, text }) => {
    const result = insert.run(name, filename, text);
    return { id: result.lastInsertRowid, name, filename };
  });
  return { added, skipped };
}
