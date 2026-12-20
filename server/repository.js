import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { migrateSqlite } from './migrations/sqlite.js';
import { prepareParsedResumes } from './ingest.js';

function mapCandidate(row) {
  return { ...row, createdAt: row.created_at ?? row.createdAt };
}

export async function createRepository({ databaseUrl = process.env.DATABASE_URL, sqlitePath = 'data/hirepilot.db', pgPool } = {}) {
  if (databaseUrl) {
    const { Pool } = await import('pg');
    const pool = pgPool || new Pool({ connectionString: databaseUrl, ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: true } : undefined });
    await migratePostgres(pool);
    return createPostgresRepository(pool);
  }
  mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
  const db = new Database(sqlitePath);
  db.pragma('journal_mode = WAL');
  migrateSqlite(db);
  return createSqliteRepository(db);
}

export function createSqliteRepository(db) {
  return {
    async listCandidates() {
      return db.prepare('SELECT id, name, filename, text, status, created_at FROM candidates ORDER BY id DESC').all().map(mapCandidate);
    },
    async getExistingHashes() {
      return new Set(db.prepare('SELECT content_hash FROM candidates').all().map(row => row.content_hash));
    },
    async insertResumes(parsedResumes) {
      const { prepared, skipped: initiallySkipped } = prepareParsedResumes(parsedResumes);
      const added = [];
      let skipped = initiallySkipped;
      const insert = db.prepare('INSERT OR IGNORE INTO candidates (name, filename, text, status, content_hash) VALUES (?, ?, ?, ?, ?)');
      const transaction = db.transaction(() => {
        for (const candidate of prepared) {
          const result = insert.run(candidate.name, candidate.filename, candidate.text, candidate.status, candidate.contentHash);
          if (result.changes) added.push({ id: Number(result.lastInsertRowid), name: candidate.name, filename: candidate.filename });
          else skipped++;
        }
      });
      transaction();
      return { added, skipped };
    },
    async updateStatus(id, status) {
      const result = db.prepare('UPDATE candidates SET status = ? WHERE id = ?').run(status, id);
      return result.changes > 0;
    },
    async deleteAllCandidates() {
      db.prepare('DELETE FROM candidates').run();
    },
    async close() { db.close(); }
  };
}

export function createPostgresRepository(pool) {
  return {
    async listCandidates() {
      const { rows } = await pool.query('SELECT id, name, filename, text, status, created_at FROM candidates ORDER BY id DESC');
      return rows.map(row => ({ ...mapCandidate(row), id: Number(row.id) }));
    },
    async getExistingHashes() {
      const { rows } = await pool.query('SELECT content_hash FROM candidates');
      return new Set(rows.map(row => row.content_hash.trim()));
    },
    async insertResumes(parsedResumes) {
      const { prepared, skipped: initiallySkipped } = prepareParsedResumes(parsedResumes);
      const client = await pool.connect();
      const added = [];
      let skipped = initiallySkipped;
      try {
        await client.query('BEGIN');
        for (const candidate of prepared) {
          const { rows } = await client.query(
            'INSERT INTO candidates (name, filename, text, status, content_hash) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (content_hash) DO NOTHING RETURNING id',
            [candidate.name, candidate.filename, candidate.text, candidate.status, candidate.contentHash]
          );
          if (rows.length) added.push({ id: Number(rows[0].id), name: candidate.name, filename: candidate.filename });
          else skipped++;
        }
        await client.query('COMMIT');
        return { added, skipped };
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally { client.release(); }
    },
    async updateStatus(id, status) {
      const result = await pool.query('UPDATE candidates SET status = $1 WHERE id = $2 RETURNING id', [status, id]);
      return result.rowCount > 0;
    },
    async deleteAllCandidates() {
      await pool.query('DELETE FROM candidates');
    },
    async close() { await pool.end(); }
  };
}

export async function migratePostgres(pool) {
  const { readFile } = await import('node:fs/promises');
  const { fileURLToPath } = await import('node:url');
  const { resolve } = await import('node:path');
  const migrationPath = resolve(fileURLToPath(new URL('./migrations/postgres/001_initial.sql', import.meta.url)));
  const migration = await readFile(migrationPath, 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    const { rows } = await client.query('SELECT version FROM schema_migrations WHERE version = $1', [1]);
    if (!rows.length) {
      await client.query(migration);
      await client.query('INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT DO NOTHING', [1]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}
