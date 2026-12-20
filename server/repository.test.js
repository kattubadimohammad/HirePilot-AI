import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { createSqliteRepository } from './repository.js';
import { migrateSqlite } from './migrations/sqlite.js';

test('SQLite repository inserts a batch atomically and skips content duplicates', async () => {
  const db = new Database(':memory:');
  migrateSqlite(db);
  const repository = createSqliteRepository(db);
  try {
    const text = 'A complete synthetic resume with enough content to pass ingestion.';
    const input = [
      { file: { originalname: 'one.pdf' }, text },
      { file: { originalname: 'copy.pdf' }, text: ` ${text} ` },
      { file: { originalname: 'empty.pdf' }, text: 'short' }
    ];
    const first = await repository.insertResumes(input);
    assert.equal(first.added.length, 1);
    assert.equal(first.skipped, 2);
    const second = await repository.insertResumes([{ file: { originalname: 'later.docx' }, text }]);
    assert.deepEqual(second, { added: [], skipped: 1 });
    const rows = await repository.listCandidates();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].filename, 'one.pdf');
  } finally { await repository.close(); }
});

test('repository preserves an imported candidate name and review status', async () => {
  const db = new Database(':memory:');
  migrateSqlite(db);
  const repository = createSqliteRepository(db);
  try {
    const result = await repository.insertResumes([{
      file: { originalname: 'candidate.pdf' },
      name: 'Original Candidate Name',
      text: 'A sufficiently long synthetic resume for testing imported metadata.',
      status: 'Shortlisted'
    }]);
    assert.equal(result.added.length, 1);
    const rows = await repository.listCandidates();
    assert.equal(rows[0].name, 'Original Candidate Name');
    assert.equal(rows[0].status, 'Shortlisted');
  } finally { await repository.close(); }
});

test('SQLite migration is repeatable and preserves pre-existing candidate rows', () => {
  const db = new Database(':memory:');
  try {
    db.exec("CREATE TABLE candidates (id INTEGER PRIMARY KEY, name TEXT NOT NULL, filename TEXT NOT NULL, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Review', created_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    db.prepare('INSERT INTO candidates (name, filename, text) VALUES (?, ?, ?)').run('Legacy Name', 'legacy.pdf', 'Legacy candidate text longer than thirty characters.');
    migrateSqlite(db);
    migrateSqlite(db);
    const row = db.prepare('SELECT name, filename, text, content_hash FROM candidates').get();
    assert.equal(row.name, 'Legacy Name');
    assert.equal(row.filename, 'legacy.pdf');
    assert.equal(row.text, 'Legacy candidate text longer than thirty characters.');
    assert.match(row.content_hash, /^[a-f0-9]{64}$/);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get().count, 1);
  } finally { db.close(); }
});

test('SQLite migration aborts duplicate legacy hashes without removing either candidate', () => {
  const db = new Database(':memory:');
  try {
    db.exec("CREATE TABLE candidates (id INTEGER PRIMARY KEY, name TEXT NOT NULL, filename TEXT NOT NULL, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Review', created_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    const insert = db.prepare('INSERT INTO candidates (name, filename, text) VALUES (?, ?, ?)');
    insert.run('First', 'one.pdf', 'Repeated candidate text longer than thirty characters.');
    insert.run('Second', 'two.pdf', 'Repeated candidate text longer than thirty characters.');
    assert.throws(() => migrateSqlite(db), /duplicate resume text/);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM candidates').get().count, 2);
    assert.equal(db.prepare('PRAGMA table_info(candidates)').all().some(column => column.name === 'content_hash'), true);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM candidates WHERE content_hash IS NOT NULL').get().count, 0);
  } finally { db.close(); }
});
