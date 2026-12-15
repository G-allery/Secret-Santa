import { getDb, type DbAdapter } from './index';
import { SCHEMA_SQL } from './schema-sql';
import { hashPassword } from '../crypto';
import { DEFAULT_TIMEZONE } from '../timezone';

declare global {
  var __secretSantaInitPromise: Promise<void> | undefined;
}

async function runBootstrap(db: DbAdapter): Promise<void> {
  await db.exec(SCHEMA_SQL);

  const configuredEmail = process.env.INITIAL_OWNER_EMAIL?.trim().toLowerCase();
  const ownerEmail = configuredEmail || 'owner@secretsanta.local';
  const ownerName = process.env.INITIAL_OWNER_NAME?.trim() || 'Platform Owner';
  const ownerPassword = process.env.INITIAL_OWNER_PASSWORD || 'OwnerAdmin#2026';

  let ownerId: string | null = null;

  // Ensure the configured INITIAL_OWNER_EMAIL exists as a global_owner (even if another owner existed)
  const targetOwnerRes = await db.query<{ id: string }>(
    `SELECT id FROM users WHERE email = $1 LIMIT 1`,
    [ownerEmail]
  );

  if (targetOwnerRes.rows[0]) {
    ownerId = targetOwnerRes.rows[0].id;
  } else {
    const existingOwners = await db.query<{ id: string }>(
      `SELECT id FROM users WHERE role = 'global_owner' LIMIT 1`
    );
    if (!existingOwners.rows[0] || configuredEmail) {
      const inserted = await db.query<{ id: string }>(
        `INSERT INTO users (email, name, role, password_hash)
         VALUES ($1, $2, 'global_owner', $3)
         ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [ownerEmail, ownerName, hashPassword(ownerPassword)]
      );
      ownerId = inserted.rows[0]?.id ?? null;
    } else {
      ownerId = existingOwners.rows[0].id;
    }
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
