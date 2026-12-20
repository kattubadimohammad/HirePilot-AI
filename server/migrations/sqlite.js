export const SQLITE_SCHEMA_VERSION = 1;

export function migrateSqlite(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS candidates (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    filename TEXT NOT NULL,
    text TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Review',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  const columns = db.prepare('PRAGMA table_info(candidates)').all().map(row => row.name);
  if (!columns.includes('content_hash')) db.exec('ALTER TABLE candidates ADD COLUMN content_hash TEXT');
  const updateHash = db.prepare('UPDATE candidates SET content_hash = ? WHERE id = ?');
  const rows = db.prepare('SELECT id, text, content_hash FROM candidates ORDER BY id').all();
  const seen = new Set();
  const updateMany = db.transaction(() => {
    for (const row of rows) {
      const hash = row.content_hash || createHash(row.text);
      if (seen.has(hash)) throw new Error('SQLite contains duplicate resume text; resolve duplicates before enabling hash protection. No candidate rows were changed.');
      seen.add(hash);
      if (!row.content_hash) updateHash.run(hash, row.id);
    }
  });
  updateMany();
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS candidates_content_hash_unique ON candidates(content_hash)');
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  db.prepare('INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)').run(SQLITE_SCHEMA_VERSION);
}

import { createHash as sha256 } from 'node:crypto';
function createHash(text) { return sha256('sha256').update(String(text).trim()).digest('hex'); }
