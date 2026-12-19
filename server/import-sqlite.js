import Database from 'better-sqlite3';
import { createRepository } from './repository.js';

const sqlitePath = process.env.SQLITE_IMPORT_PATH || 'data/hirepilot.db';
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to the PostgreSQL destination before running this explicit import.');
const source = new Database(sqlitePath, { readonly: true, fileMustExist: true });
let destination;
try {
  destination = await createRepository();
  const rows = source.prepare('SELECT name, filename, text, status FROM candidates ORDER BY id').all();
  const parsed = rows.map(row => ({
    file: { originalname: row.filename },
    name: row.name,
    text: row.text,
    status: row.status
  }));
  const result = await destination.insertResumes(parsed);
  console.log(`Imported ${result.added.length} candidates; skipped ${result.skipped} duplicates or empty resumes.`);
} finally {
  source.close();
  await destination?.close();
}
