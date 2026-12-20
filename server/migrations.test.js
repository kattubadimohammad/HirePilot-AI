import test from 'node:test';
import assert from 'node:assert/strict';
import { migratePostgres } from './repository.js';

test('PostgreSQL migration applies once and records its version in one transaction', async () => {
  const calls = [];
  const client = {
    async query(sql, values) {
      calls.push({ sql: sql.trim(), values });
      if (sql.includes('SELECT version')) return { rows: [] };
      return { rows: [], rowCount: 1 };
    },
    release() { calls.push({ sql: 'RELEASE' }); }
  };
  await migratePostgres({ connect: async () => client });
  assert.equal(calls[0].sql, 'BEGIN');
  assert.ok(calls.some(call => call.sql.startsWith('CREATE TABLE candidates')));
  assert.ok(calls.some(call => call.sql.startsWith('INSERT INTO schema_migrations')));
  assert.equal(calls.at(-2).sql, 'COMMIT');
  assert.equal(calls.at(-1).sql, 'RELEASE');
});

test('PostgreSQL migration rolls back when the migration fails', async () => {
  const calls = [];
  const client = {
    async query(sql) {
      calls.push(sql.trim());
      if (sql.includes('SELECT version')) return { rows: [] };
      if (sql.startsWith('CREATE TABLE candidates')) throw new Error('simulated migration failure');
      return { rows: [] };
    },
    release() {}
  };
  await assert.rejects(migratePostgres({ connect: async () => client }), /simulated migration failure/);
  assert.equal(calls.at(-1), 'ROLLBACK');
});
