import mammoth from 'mammoth';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// pdf-parse 1.x / its bundled PDF.js retains document state between calls in
// one Node isolate. Keep each parse in a fresh child process so batch uploads
// cannot inherit the prior PDF's parsed document state.
const isolatedPdfParser = String.raw`
const chunks = [];
process.stdin.on('data', chunk => chunks.push(chunk));
process.stdin.on('end', async () => {
  try {
    const result = await require('pdf-parse')(Buffer.concat(chunks));
    process.stdout.write(result.text);
  } catch (error) {
    process.stderr.write(error?.stack || String(error));
    process.exitCode = 1;
  }
});
`;

function extractPdfInIsolatedProcess(buffer) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-e', isolatedPdfParser], {
      cwd: process.cwd(),
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timeout = setTimeout(() => {
      child.kill();
      finish(new Error('PDF parsing exceeded the 30 second limit.'));
    }, 30_000);
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      error ? reject(error) : resolve(value);
    };
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    child.once('error', error => finish(error));
    child.once('close', code => {
      if (code === 0) finish(null, stdout.trim());
      else finish(new Error('Unable to parse PDF. Check that the file is a valid, text-based PDF.'));
    });
    child.stdin.once('error', error => finish(error));
    child.stdin.end(buffer);
  });
}

export async function extractText(file) {
  if (file.mimetype === 'application/pdf') {
    return extractPdfInIsolatedProcess(file.buffer);
  }
  if (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    try {
      const { value } = await mammoth.extractRawText({ buffer: file.buffer });
      return value.trim();
    } catch {
      throw new Error('Unable to parse DOCX. Check that the file is a valid .docx file.');
    }
  }
  throw new Error('Only PDF and DOCX resumes are supported.');
}

export async function extractResumeBatch(files) {
  return Promise.all(files.map(async file => ({ file, text: await extractText(file) })));
}
