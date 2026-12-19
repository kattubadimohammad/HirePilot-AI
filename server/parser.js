import { spawn } from 'node:child_process';
import path from 'node:path';

export const MAX_CONCURRENT_PARSERS = 2;
export const PARSER_TIMEOUT_MS = 15_000;
const MAX_PARSED_TEXT_BYTES = 1_000_000;
const MAX_QUEUED_PARSERS = 50;
const PDF_MIME = 'application/pdf';
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const GENERIC_MIMES = new Set(['', 'application/octet-stream', 'binary/octet-stream', 'application/zip', 'application/x-zip-compressed']);

// Each parser runs in a separate Node process so a malformed document or stuck parser
// cannot block other uploads or retain parser state between candidates.
const isolatedParser = String.raw`
const chunks = [];
process.stdin.on('data', chunk => chunks.push(chunk));
process.stdin.on('end', async () => {
  try {
    const buffer = Buffer.concat(chunks);
    let text;
    if (process.argv[1] === 'pdf') {
      text = (await require('pdf-parse')(buffer)).text;
    } else {
      text = (await require('mammoth').extractRawText({ buffer })).value;
    }
    process.stdout.write(text || '');
  } catch {
    process.exitCode = 1;
  }
});
`;

let activeParsers = 0;
const parserQueue = [];

async function withParserSlot(callback) {
  const queued = activeParsers >= MAX_CONCURRENT_PARSERS;
  if (queued) {
    if (parserQueue.length >= MAX_QUEUED_PARSERS) throw new Error('Parsing is busy. Try this batch again shortly.');
    await new Promise((resolve, reject) => {
      const entry = { resolve, reject, timer: null };
      entry.timer = setTimeout(() => {
        const index = parserQueue.indexOf(entry);
        if (index >= 0) parserQueue.splice(index, 1);
        reject(new Error('Parsing is busy. Try this batch again shortly.'));
      }, PARSER_TIMEOUT_MS);
      parserQueue.push(entry);
    });
  }
  else activeParsers++;
  try { return await callback(); }
  finally {
    const next = parserQueue.shift();
    if (next) clearTimeout(next.timer);
    else activeParsers--;
    next?.resolve();
  }
}

function safeFilename(file) {
  return path.basename(String(file?.originalname || 'resume')).slice(0, 120);
}

export function detectResumeType(file) {
  const name = String(file?.originalname || '').toLowerCase();
  const mime = String(file?.mimetype || '').toLowerCase();
  const buffer = file?.buffer;
  if (!Buffer.isBuffer(buffer) || !buffer.length) return { error: 'The file is empty or unreadable.' };

  const pdfSignature = buffer.subarray(0, 1024).includes(Buffer.from('%PDF-'));
  const zipSignature = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) || (buffer[2] === 0x05 && buffer[3] === 0x06) || (buffer[2] === 0x07 && buffer[3] === 0x08));
  const declaredType = pdfSignature ? PDF_MIME : zipSignature ? DOCX_MIME : null;

  if (!declaredType) return { error: 'The file content is not a supported PDF or DOCX document.' };
  const expectedExtension = declaredType === PDF_MIME ? '.pdf' : '.docx';
  if (path.extname(name) !== expectedExtension) return { error: `The file content does not match its ${path.extname(name) || 'missing'} extension.` };
  if (!GENERIC_MIMES.has(mime) && mime !== declaredType) return { error: 'The file content does not match its declared file type.' };
  return { type: declaredType === PDF_MIME ? 'pdf' : 'docx' };
}

function parseInIsolatedProcess(buffer, type, timeoutMs = PARSER_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-e', isolatedParser, type], {
      cwd: process.cwd(),
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore']
    });
    let stdout = '';
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      error ? reject(error) : resolve(value);
    };
    const timeout = setTimeout(() => {
      child.kill();
      finish(new Error('timeout'));
    }, timeoutMs);
    child.stdout.setEncoding('utf8').on('data', chunk => {
      stdout += chunk;
      if (Buffer.byteLength(stdout, 'utf8') > MAX_PARSED_TEXT_BYTES) {
        child.kill();
        finish(new Error('too_large'));
      }
    });
    child.once('error', () => finish(new Error('parse_failed')));
    child.once('close', code => {
      if (settled) return;
      if (code !== 0) return finish(new Error('parse_failed'));
      finish(null, stdout.trim());
    });
    child.stdin.once('error', () => finish(new Error('parse_failed')));
    child.stdin.end(buffer);
  });
}

export async function extractText(file, { timeoutMs = PARSER_TIMEOUT_MS } = {}) {
  const detected = detectResumeType(file);
  if (detected.error) throw new Error(detected.error);
  try {
    return await parseInIsolatedProcess(file.buffer, detected.type, timeoutMs);
  } catch (error) {
    if (error.message === 'timeout') throw new Error('Parsing took too long. Try a smaller or simpler document.');
    if (error.message === 'too_large') throw new Error('The extracted resume text is too large to process.');
    throw new Error(detected.type === 'pdf'
      ? 'This PDF could not be read. Upload a valid, text-based PDF.'
      : 'This DOCX could not be read. Upload a valid Word document.');
  }
}

async function mapWithConcurrency(items, concurrency, callback) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await callback(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function extractResumeBatch(files, options = {}) {
  const concurrency = Math.max(1, Math.min(MAX_CONCURRENT_PARSERS, Number.isInteger(options.concurrency) ? options.concurrency : MAX_CONCURRENT_PARSERS));
  const timeoutMs = Math.max(1, Math.min(PARSER_TIMEOUT_MS, Number.isFinite(options.timeoutMs) ? options.timeoutMs : PARSER_TIMEOUT_MS));
  return mapWithConcurrency(files, concurrency, async file => {
    try {
      const text = await withParserSlot(() => extractText(file, { timeoutMs }));
      if (!text.trim()) return { file, error: 'No readable text was found. Use a text-based PDF or a DOCX with resume content.' };
      return { file, text };
    } catch (error) {
      return { file, error: error.message || 'This file could not be read.' };
    }
  });
}
