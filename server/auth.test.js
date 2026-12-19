import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from './index.js';

const recruiterToken = 'recruiter-demo-token-0123456789abcdef';
const viewerToken = 'viewer-demo-token-0123456789abcdef';
const frontendOrigin = 'http://localhost:5173';

function makeRepository(overrides = {}) {
  const calls = { list: 0, insert: 0, update: 0, delete: 0 };
  const repository = {
    async listCandidates() {
      calls.list++;
      return [{ id: 7, name: 'Synthetic Candidate', filename: 'synthetic.pdf', text: 'Fictional resume text for API authorization tests.', status: 'Review' }];
    },
    async insertResumes(parsed) {
      calls.insert++;
      return { added: parsed.map(() => ({ id: 8, name: 'Synthetic Candidate', filename: 'synthetic.pdf' })), skipped: 0 };
    },
    async updateStatus(_id, _status) { calls.update++; return true; },
    async deleteAllCandidates() { calls.delete++; },
    ...overrides
  };
  return { repository, calls };
}

async function withServer({ repository, calls, parseResumes } = {}, run) {
  const repo = repository ? { repository, calls } : makeRepository();
  const app = createApp({
    repository: repo.repository,
    tokens: { recruiterToken, viewerToken },
    frontendOrigin,
    parseResumes: parseResumes || (async files => files.map(file => ({ file, text: 'Synthetic resume text that is safely longer than thirty characters.' })))
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  try { await run(`http://127.0.0.1:${address.port}`, repo); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

const bearer = token => ({ Authorization: `Bearer ${token}` });

test('candidate data rejects missing and invalid credentials before repository access', async () => {
  await withServer({}, async (base, { calls }) => {
    const missing = await fetch(`${base}/api/candidates`);
    assert.equal(missing.status, 401);
    assert.deepEqual(await missing.json(), { error: 'Authentication required.' });
    const invalid = await fetch(`${base}/api/candidates`, { headers: bearer('incorrect-token') });
    assert.equal(invalid.status, 401);
    assert.deepEqual(await invalid.json(), { error: 'Invalid credentials.' });
    const unauthenticatedUpload = await fetch(`${base}/api/candidates`, { method: 'POST' });
    assert.equal(unauthenticatedUpload.status, 401);
    const unauthenticatedStatus = await fetch(`${base}/api/candidates/7`, { method: 'PATCH', body: JSON.stringify({ status: 'Passed' }) });
    assert.equal(unauthenticatedStatus.status, 401);
    assert.equal(calls.list, 0);
    assert.equal(calls.insert, 0);
    assert.equal(calls.update, 0);
  });
});

test('viewer token authorizes reads but not upload or status changes', async () => {
  await withServer({}, async (base, { calls }) => {
    const read = await fetch(`${base}/api/candidates`, { headers: bearer(viewerToken) });
    assert.equal(read.status, 200);
    assert.match((await read.text()), /Fictional resume text/);

    const upload = await fetch(`${base}/api/candidates`, { method: 'POST', headers: bearer(viewerToken) });
    assert.equal(upload.status, 403);
    const status = await fetch(`${base}/api/candidates/7`, {
      method: 'PATCH', headers: { ...bearer(viewerToken), 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'Passed' })
    });
    assert.equal(status.status, 403);
    assert.equal(calls.insert, 0);
    assert.equal(calls.update, 0);
  });
});

test('recruiter token authorizes candidate listing, resume upload, and status updates', async () => {
  await withServer({}, async (base, { calls }) => {
    const read = await fetch(`${base}/api/candidates`, { headers: bearer(recruiterToken) });
    assert.equal(read.status, 200);

    const form = new FormData();
    form.append('resumes', new Blob(['synthetic file bytes'], { type: 'application/pdf' }), 'synthetic.pdf');
    const upload = await fetch(`${base}/api/candidates`, { method: 'POST', headers: bearer(recruiterToken), body: form });
    assert.equal(upload.status, 201);
    assert.equal(calls.insert, 1);

    const status = await fetch(`${base}/api/candidates/7`, {
      method: 'PATCH', headers: { ...bearer(recruiterToken), 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'Shortlisted' })
    });
    assert.equal(status.status, 200);
    assert.deepEqual(await status.json(), { id: 7, status: 'Shortlisted' });
    assert.equal(calls.update, 1);
  });
});

test('job-ad generation requires a valid read token', async () => {
  await withServer({}, async base => {
    const missing = await fetch(`${base}/api/jobs/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jd: 'Senior engineer role with React, Node.js, SQL and strong communication skills.' })
    });
    assert.equal(missing.status, 401);

    const viewer = await fetch(`${base}/api/jobs/generate`, {
      method: 'POST',
      headers: { ...bearer(viewerToken), 'Content-Type': 'application/json' },
      body: JSON.stringify({ jd: 'Senior engineer role with React, Node.js, SQL and strong communication skills.' })
    });
    assert.equal(viewer.status, 200);
    assert.ok((await viewer.json()).advertisement);
  });
});

test('a mixed upload batch stores successful parses and reports individual failures', async () => {
  const { repository, calls } = makeRepository();
  let insertedFiles = [];
  repository.insertResumes = async parsed => {
    calls.insert++;
    insertedFiles = parsed.map(item => item.file.originalname);
    return { added: parsed.map(item => ({ id: 9, filename: item.file.originalname })), skipped: 0 };
  };
  const parseResumes = async files => [
    { file: files[0], text: 'Synthetic successful resume text for batch upload.' },
    { file: files[1], error: 'This PDF could not be read. Upload a valid, text-based PDF.' }
  ];
  await withServer({ repository, calls, parseResumes }, async base => {
    const form = new FormData();
    form.append('resumes', new Blob(['first'], { type: 'application/pdf' }), 'working.pdf');
    form.append('resumes', new Blob(['second'], { type: 'application/pdf' }), 'broken.pdf');
    const response = await fetch(`${base}/api/candidates`, { method: 'POST', headers: bearer(recruiterToken), body: form });
    assert.equal(response.status, 201);
    const result = await response.json();
    assert.deepEqual(insertedFiles, ['working.pdf']);
    assert.equal(result.added.length, 1);
    assert.deepEqual(result.failures, [{ filename: 'broken.pdf', error: 'This PDF could not be read. Upload a valid, text-based PDF.' }]);
    assert.match(result.message, /Analysed 1 resume; 1 file could not be processed/);
  });
});

test('delete-all route is removed and cannot call a destructive repository method', async () => {
  await withServer({}, async (base, { calls }) => {
    const unauthenticated = await fetch(`${base}/api/candidates`, { method: 'DELETE' });
    assert.equal(unauthenticated.status, 404);
    const authenticated = await fetch(`${base}/api/candidates`, { method: 'DELETE', headers: bearer(recruiterToken) });
    assert.equal(authenticated.status, 404);
    assert.deepEqual(await authenticated.json(), { error: 'API route not found.' });
    assert.equal(calls.delete, 0);
  });
});

test('CORS returns an allow-origin header only for the configured frontend', async () => {
  await withServer({}, async (base) => {
    const allowed = await fetch(`${base}/api/candidates`, { headers: { ...bearer(recruiterToken), Origin: frontendOrigin } });
    assert.equal(allowed.headers.get('access-control-allow-origin'), frontendOrigin);
    const denied = await fetch(`${base}/api/candidates`, { headers: { ...bearer(recruiterToken), Origin: 'https://untrusted.example' } });
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
  });
});

test('internal errors return a generic message without database details', async () => {
  const { repository, calls } = makeRepository({ async listCandidates() { calls.list++; throw new Error('database password=private-data'); } });
  const originalError = console.error;
  console.error = () => {};
  try {
    await withServer({ repository, calls }, async base => {
      const response = await fetch(`${base}/api/candidates`, { headers: bearer(recruiterToken) });
      const body = await response.text();
      assert.equal(response.status, 500);
      assert.equal(body, JSON.stringify({ error: 'The request could not be completed.' }));
      assert.doesNotMatch(body, /password|private-data|stack/i);
    });
  } finally { console.error = originalError; }
});

test('auth token environment requires strong, distinct secrets', () => {
  assert.throws(() => createApp({ repository: makeRepository().repository, tokens: { recruiterToken: 'short' } }), /at least 32 bytes/);
  assert.throws(() => createApp({ repository: makeRepository().repository, tokens: { recruiterToken, viewerToken: recruiterToken } }), /must be different/);
});
