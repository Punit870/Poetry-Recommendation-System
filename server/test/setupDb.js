// Test-only helper: builds a pg-mem instance, runs the real
// migration SQL against it, and monkey-patches the 'pg' module's
// Pool so that src/config/db.js (which the whole app imports)
// transparently talks to pg-mem instead of a real network socket.
// This lets us exercise the ACTUAL route/service code, unmodified.

const { newDb } = require('pg-mem');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

function buildMockPool() {
  const db = newDb({ autoCreateForeignKeyIndices: true });

  db.registerExtension('pgcrypto', (schema) => {
    schema.registerFunction({
      name: 'gen_random_uuid',
      returns: 'uuid',
      implementation: () => uuidv4(),
      impure: true,
    });
  });

  const migrationSql = fs.readFileSync(
    path.join(__dirname, '..', 'migrations', '001_initial_schema.sql'),
    'utf8'
  );
  db.public.none(migrationSql);

  // pg-mem can fully emulate the 'pg' driver, including Pool.
  const { Pool } = db.adapters.createPg();
  return new Pool();
}

module.exports = { buildMockPool };
