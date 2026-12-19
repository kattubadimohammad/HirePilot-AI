
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepository } from './repository.js';

const databaseUrl = process.env.HIREPILOT_TEST_DATABASE_URL;

test(
  'PostgreSQL integration: migration, insertion, duplicates, listing, status and persistence',
  { skip: !databaseUrl ? 'HIREPILOT_TEST_DATABASE_URL is not configured' : false },
  async () => {
    const url = new URL(databaseUrl);

    // Strict safety checks: never run against the main database.
    assert.equal(url.protocol, 'postgresql:');
    assert.equal(url.hostname, 'localhost');
    assert.equal(url.port, '5432');
    assert.equal(url.pathname, '/hirepilot_ai_test');
    assert.equal(decodeURIComponent(url.username), 'hirepilot_app');

    const { Pool } = await import('pg');
    const verificationPool = new Pool({
      connectionString: databaseUrl
    });

    try {
      const identity = await verificationPool.query(
        'SELECT current_database() AS database, current_user AS username'
      );

      assert.equal(identity.rows[0].database, 'hirepilot_ai_test');
      assert.equal(identity.rows[0].username, 'hirepilot_app');
    } finally {
      await verificationPool.end();
    }

    const syntheticText =
      'HirePilot PostgreSQL integration test candidate. ' +
      'Synthetic software engineer with JavaScript, React, SQL, ' +
      'and four years of experience.';

    const repository = await createRepository({ databaseUrl });

    let candidateId;

    try {
      const first = await repository.insertResumes([
        {
          file: { originalname: 'HirePilot_Integration_Test.pdf' },
          name: 'HirePilot Integration Test Candidate',
          text: syntheticText
        }
      ]);

      assert.ok(
        (first.added.length === 1 && first.skipped === 0) ||
        (first.added.length === 0 && first.skipped === 1),
        'Expected one insertion or an existing duplicate'
      );

      const duplicate = await repository.insertResumes([
        {
          file: { originalname: 'HirePilot_Integration_Duplicate.pdf' },
          name: 'HirePilot Integration Duplicate',
          text: syntheticText
        }
      ]);

      assert.equal(duplicate.added.length, 0);
      assert.equal(duplicate.skipped, 1);

      const candidates = await repository.listCandidates();

      const candidate = candidates.find(
        item => item.filename === 'HirePilot_Integration_Test.pdf'
      );

      assert.ok(candidate, 'Synthetic integration candidate should exist');
      candidateId = candidate.id;

      const updated = await repository.updateStatus(
        candidateId,
        'Shortlisted'
      );

      assert.equal(updated, true);

      const afterUpdate = await repository.listCandidates();
      const updatedCandidate = afterUpdate.find(
        item => item.id === candidateId
      );

      assert.equal(updatedCandidate.status, 'Shortlisted');
    } finally {
      await repository.close();
    }

    // Reopen repository to verify persistence and repeatable migration.
    const reopened = await createRepository({ databaseUrl });

    try {
      const persisted = await reopened.listCandidates();
      const candidate = persisted.find(item => item.id === candidateId);

      assert.ok(candidate, 'Candidate should persist after repository restart');
      assert.equal(candidate.status, 'Shortlisted');
    } finally {
      await reopened.close();
    }
  }
);
