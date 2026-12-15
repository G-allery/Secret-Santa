import fs from 'node:fs';
import path from 'node:path';
import { getDb, type DbAdapter } from './index';
import { hashPassword } from '../crypto';
import { DEFAULT_TIMEZONE } from '../timezone';

declare global {
  var __secretSantaInitPromise: Promise<void> | undefined;
}

const INITIAL_SCHEMA_FALLBACK = `
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('global_owner', 'event_admin')),
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  supabase_auth_id UUID UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

async function runBootstrap(db: DbAdapter): Promise<void> {
  const migrationPath = path.join(process.cwd(), 'supabase', 'migrations', '001_initial_schema.sql');
  const schemaSql = fs.existsSync(migrationPath)
    ? fs.readFileSync(migrationPath, 'utf8')
    : INITIAL_SCHEMA_FALLBACK;

  await db.exec(schemaSql);

  // Seed initial Global Owner if none exists
  const existingOwners = await db.query<{ id: string }>(
    `SELECT id FROM users WHERE role = 'global_owner' LIMIT 1`
  );

  let ownerId: string | null = existingOwners.rows[0]?.id ?? null;

  if (!ownerId) {
    const ownerEmail = (process.env.INITIAL_OWNER_EMAIL || 'owner@secretsanta.local').toLowerCase();
    const ownerName = process.env.INITIAL_OWNER_NAME || 'Platform Owner';
    const ownerPassword = process.env.INITIAL_OWNER_PASSWORD || 'OwnerAdmin#2026';

    const inserted = await db.query<{ id: string }>(
      `INSERT INTO users (email, name, role, password_hash)
       VALUES ($1, $2, 'global_owner', $3)
       ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [ownerEmail, ownerName, hashPassword(ownerPassword)]
    );
    ownerId = inserted.rows[0]?.id ?? null;
  }

  // Seed initial SECRET SANTA lookup verification password (hashed) if not yet configured
  const existingLookup = await db.query<{ key: string }>(
    `SELECT key FROM platform_settings WHERE key = 'lookup_password_hash' LIMIT 1`
  );

  if (existingLookup.rows.length === 0) {
    const initialLookupPass = process.env.INITIAL_LOOKUP_PASSWORD || 'ch222ch222';
    await db.query(
      `INSERT INTO platform_settings (key, value, updated_by)
       VALUES ('lookup_password_hash', $1::jsonb, $2)
       ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify({ hash: hashPassword(initialLookupPass) }), ownerId]
    );
  }

  // Seed default platform config
  await db.query(
    `INSERT INTO platform_settings (key, value, updated_by)
     VALUES ('platform_config', $1::jsonb, $2)
     ON CONFLICT (key) DO NOTHING`,
    [
      JSON.stringify({
        defaultTimezone: DEFAULT_TIMEZONE,
        defaultLocale: 'ar',
      }),
      ownerId,
    ]
  );
}

export async function ensureDbReady(): Promise<DbAdapter> {
  const db = await getDb();
  if (!globalThis.__secretSantaInitPromise) {
    globalThis.__secretSantaInitPromise = runBootstrap(db).catch((err) => {
      globalThis.__secretSantaInitPromise = undefined;
      throw err;
    });
  }
  await globalThis.__secretSantaInitPromise;
  return db;
}
