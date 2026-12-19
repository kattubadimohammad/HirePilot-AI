export function insertParsedResumes(parsedResumes, insert, existingTexts = []) {
  const added = [];
  const seenTexts = new Set(existingTexts);
  for (const { file, text } of parsedResumes) {
    const normalizedText = text.trim();
    if (normalizedText.length < 30 || seenTexts.has(normalizedText)) continue;
    const base = file.originalname.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const name = text.match(/(?:name\s*[:\-]\s*)([A-Z][\w' -]{2,45})/i)?.[1]?.trim() || base;
    const result = insert.run(name.slice(0, 80), file.originalname.slice(0, 200), text.slice(0, 60000));
    added.push({ id: result.lastInsertRowid, name, filename: file.originalname });
    seenTexts.add(normalizedText);
  }
  return { added, skipped: parsedResumes.length - added.length };
}
