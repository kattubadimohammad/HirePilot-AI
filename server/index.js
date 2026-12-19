import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractResumeBatch } from './parser.js';
import { createRepository } from './repository.js';
import { rankCandidates } from './matcher.js';
import { createAuthorization, readAuthTokens } from './auth.js';

const MAX_BATCH_BYTES = 25 * 1024 * 1024;
const MAX_CONCURRENT_UPLOAD_REQUESTS = 2;
let activeUploadRequests = 0;

function createBatchMemoryStorage() {
  return {
    _handleFile(req, file, callback) {
      const chunks = [];
      let fileSize = 0;
      let overBatchLimit = false;
      file.stream.on('data', chunk => {
        fileSize += chunk.length;
        req.hirePilotUploadBytes = (req.hirePilotUploadBytes || 0) + chunk.length;
        if (req.hirePilotUploadBytes > MAX_BATCH_BYTES) {
          overBatchLimit = true;
          chunks.length = 0;
        } else if (!overBatchLimit) chunks.push(chunk);
      });
      file.stream.once('error', callback);
      file.stream.once('end', () => {
        if (overBatchLimit) return callback(new Error('Upload batch exceeds the 25 MB limit.'));
        callback(null, { buffer: Buffer.concat(chunks, fileSize), size: fileSize });
      });
    },
    _removeFile(_req, file, callback) {
      delete file.buffer;
      callback(null);
    }
  };
}

function limitConcurrentUploadRequests(_req, res, next) {
  if (activeUploadRequests >= MAX_CONCURRENT_UPLOAD_REQUESTS) {
    return res.status(429).json({ error: 'Two resume batches are already processing. Try again shortly.' });
  }
  activeUploadRequests++;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    activeUploadRequests--;
  };
  res.once('finish', release);
  res.once('close', release);
  next();
}

export function createApp({ repository, tokens, frontendOrigin = process.env.FRONTEND_ORIGIN, parseResumes = extractResumeBatch } = {}) {
  if (!repository) throw new Error('A repository must be provided to create the API app.');
  const authorize = createAuthorization(tokens);
  const app = express();
  const corsOrigin = (origin, callback) => {
    callback(null, !origin || (frontendOrigin && origin === frontendOrigin));
  };

  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: '1mb' }));

  const upload = multer({
    storage: createBatchMemoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 25 }
  });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.get('/api/candidates', authorize('candidates:read'), async (req, res, next) => {
    try {
      const jd = String(req.query.jd || '');
      const rows = await repository.listCandidates();
      res.json(jd ? rankCandidates(rows, jd) : rows);
    } catch (error) { next(error); }
  });

  app.post('/api/candidates', authorize('candidates:write'), limitConcurrentUploadRequests, upload.array('resumes', 25), async (req, res, next) => {
    if (!req.files?.length) return res.status(400).json({ error: 'Choose at least one PDF or DOCX resume.' });
    if (req.files.reduce((total, file) => total + file.size, 0) > MAX_BATCH_BYTES) {
      return res.status(413).json({ error: 'This batch is too large. Upload no more than 25 MB at a time.' });
    }
    let parsedResumes;
    try {
      parsedResumes = await parseResumes(req.files);
    } catch {
      return res.status(422).json({ error: 'The resume batch could not be processed. Try again with valid PDF or DOCX files.' });
    }

    try {
      const successful = parsedResumes.filter(item => typeof item.text === 'string' && !item.error);
      const failures = parsedResumes.filter(item => item.error || typeof item.text !== 'string').map(item => ({
        filename: String(item.file?.originalname || 'Resume').replace(/[\\/]/g, '').slice(0, 120),
        error: item.error || 'This file could not be read.'
      }));
      const { added, skipped } = successful.length
        ? await repository.insertResumes(successful)
        : { added: [], skipped: 0 };
      const message = added.length
        ? `Analysed ${added.length} resume${added.length === 1 ? '' : 's'}${failures.length ? `; ${failures.length} file${failures.length === 1 ? '' : 's'} could not be processed` : ''}.`
        : failures.length
          ? `No resumes were added; ${failures.length} file${failures.length === 1 ? '' : 's'} could not be processed.`
          : `No new resumes added; ${skipped} empty or duplicate file${skipped === 1 ? '' : 's'} skipped.`;
      res.status(201).json({ added, skipped, failures, message });
    } catch (error) { next(error); }
  });

  app.patch('/api/candidates/:id', authorize('candidates:write'), async (req, res, next) => {
    const status = ['Review', 'Shortlisted', 'Passed'].includes(req.body?.status) ? req.body.status : null;
    if (!status) return res.status(400).json({ error: 'Status must be Review, Shortlisted, or Passed.' });
    try {
      if (!await repository.updateStatus(req.params.id, status)) return res.status(404).json({ error: 'Candidate not found.' });
      res.json({ id: Number(req.params.id), status });
    } catch (error) { next(error); }
  });

  app.post('/api/jobs/generate', authorize('candidates:read'), (req, res) => {
    const jd = String(req.body.jd || '').trim();
    if (jd.length < 40) return res.status(400).json({ error: 'Add a fuller job description (at least 40 characters).' });
    const lines = jd.split(/\n+/).map(line => line.trim()).filter(Boolean);
    const title = lines[0].replace(/^(job title|position)\s*[:\-]\s*/i, '').slice(0, 100);
    const skills = ['React', 'Node.js', 'Python', 'SQL', 'communication', 'leadership', 'analytics'].filter(skill => jd.toLowerCase().includes(skill.toLowerCase()));
    const platforms = skills.some(skill => ['React', 'Node.js', 'Python', 'SQL'].includes(skill))
      ? ['LinkedIn', 'Wellfound', 'Indeed']
      : ['LinkedIn', 'Indeed', 'Glassdoor'];
    res.json({
      title,
      advertisement: `${title}\n\nAbout the role\n${lines.slice(1).join(' ')}\n\nWhat you’ll bring\n${skills.length ? skills.map(skill => `• ${skill}`).join('\n') : '• Relevant experience and a track record of delivering results'}\n• Clear communication and collaborative problem solving\n\nWe welcome applicants whose experience matches the role requirements. Please apply with your resume and a short note about relevant work.`,
      platforms
    });
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));

  const distPath = path.resolve('dist');
  if (existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*splat', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  app.use((error, req, res, _next) => {
    if (res.headersSent) return;
    if (error instanceof multer.MulterError) {
      return res.status(400).json({ error: 'Upload could not be processed. Check file size and batch limits.' });
    }
    if (error.message === 'Upload batch exceeds the 25 MB limit.') {
      return res.status(413).json({ error: 'This batch is too large. Upload no more than 25 MB at a time.' });
    }
    if (error.status === 400 || error.status === 413) {
      return res.status(error.status).json({ error: 'Invalid or oversized request.' });
    }
    console.error('API request failed.', req.method, req.path);
    return res.status(500).json({ error: 'The request could not be completed.' });
  });

  return app;
}

async function startServer() {
  const tokens = readAuthTokens();
  const repository = await createRepository();
  const app = createApp({ repository, tokens });
  const port = process.env.PORT || 3001;
  app.listen(port, () => console.log(`HirePilot API listening on port ${port}`));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch(() => {
    console.error('HirePilot API startup failed. Check database configuration and required authentication environment variables.');
    process.exitCode = 1;
  });
}
