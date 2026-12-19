import express from 'express';
import cors from 'cors';
import multer from 'multer';
import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { extractResumeBatch } from './parser.js';
import { insertParsedResumes } from './ingest.js';
import { rankCandidates } from './matcher.js';

const app = express();
const port = process.env.PORT || 3001;
mkdirSync('data', { recursive: true });
const db = new Database('data/hirepilot.db');
db.pragma('journal_mode = WAL');
db.exec(`CREATE TABLE IF NOT EXISTS candidates (id INTEGER PRIMARY KEY, name TEXT NOT NULL, filename TEXT NOT NULL, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Review', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
app.use(cors()); app.use(express.json({ limit: '1mb' }));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 25 }, fileFilter: (_req, file, cb) => {
  const allowed = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
  cb(allowed.includes(file.mimetype) ? null : new Error('Only PDF and DOCX files are accepted.'), allowed.includes(file.mimetype));
} });
app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/candidates', (req, res) => {
  const jd = String(req.query.jd || '');
  const rows = db.prepare('SELECT id, name, filename, text, status, created_at as createdAt FROM candidates ORDER BY id DESC').all();
  res.json(jd ? rankCandidates(rows, jd) : rows);
});
app.post('/api/candidates', upload.array('resumes', 25), async (req, res, next) => {
  try {
    if (!req.files?.length) return res.status(400).json({ error: 'Choose at least one PDF or DOCX resume.' });
    const parsedResumes = await extractResumeBatch(req.files);
    const existingTexts = db.prepare('SELECT text FROM candidates').all().map(row => row.text);
    const { added, skipped } = insertParsedResumes(parsedResumes, db.prepare('INSERT INTO candidates (name, filename, text) VALUES (?, ?, ?)'), existingTexts);
    const message = added.length ? `Analysed ${added.length} resume${added.length === 1 ? '' : 's'}.` : `No new resumes added; ${skipped} empty or duplicate file${skipped === 1 ? '' : 's'} skipped.`;
    res.status(201).json({ added, skipped, message });
  } catch (error) { next(error); }
});
app.patch('/api/candidates/:id', (req, res) => {
  const status = ['Review', 'Shortlisted', 'Passed'].includes(req.body.status) ? req.body.status : null;
  if (!status) return res.status(400).json({ error: 'Status must be Review, Shortlisted, or Passed.' });
  const result = db.prepare('UPDATE candidates SET status = ? WHERE id = ?').run(status, req.params.id);
  if (!result.changes) return res.status(404).json({ error: 'Candidate not found.' });
  res.json({ id: Number(req.params.id), status });
});
app.delete('/api/candidates', (_req, res) => { db.prepare('DELETE FROM candidates').run(); res.json({ ok: true }); });
app.post('/api/jobs/generate', (req, res) => {
  const jd = String(req.body.jd || '').trim();
  if (jd.length < 40) return res.status(400).json({ error: 'Add a fuller job description (at least 40 characters).' });
  const lines = jd.split(/\n+/).map(s => s.trim()).filter(Boolean);
  const title = lines[0].replace(/^(job title|position)\s*[:\-]\s*/i, '').slice(0, 100);
  const skills = ['React', 'Node.js', 'Python', 'SQL', 'communication', 'leadership', 'analytics'].filter(s => jd.toLowerCase().includes(s.toLowerCase()));
  const platforms = skills.some(s => ['React','Node.js','Python','SQL'].includes(s)) ? ['LinkedIn', 'Wellfound', 'Indeed'] : ['LinkedIn', 'Indeed', 'Glassdoor'];
  res.json({ title, advertisement: `${title}\n\nAbout the role\n${lines.slice(1).join(' ')}\n\nWhat you’ll bring\n${skills.length ? skills.map(s => `• ${s}`).join('\n') : '• Relevant experience and a track record of delivering results'}\n• Clear communication and collaborative problem solving\n\nWe welcome applicants whose experience matches the role requirements. Please apply with your resume and a short note about relevant work.`, platforms });
});
app.use((err, _req, res, _next) => { const status = err instanceof multer.MulterError ? 400 : 422; res.status(status).json({ error: err.message || 'Unable to process request.' }); });
const distPath = path.resolve('dist');
if (existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*splat', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
}
app.listen(port, () => console.log(`HirePilot API listening on http://localhost:${port}`));
