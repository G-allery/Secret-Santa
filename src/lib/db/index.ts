import path from 'node:path';
import fs from 'node:fs';

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
}

export interface DbClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
}

export interface DbAdapter extends DbClient {
  kind: 'pg' | 'pglite';
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
}

declare global {
  var __secretSantaDbPromise: Promise<DbAdapter> | undefined;
}

async function createPgAdapter(connectionString: string): Promise<DbAdapter> {
  const { Pool } = await import('pg');
  const pool = new Pool({
    connectionString,
    ssl:
      process.env.DATABASE_SSL === 'false'
        ? false
        : connectionString.includes('localhost') || connectionString.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
  });

  return {
    kind: 'pg',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const res = await pool.query(sql, params);
      return { rows: res.rows as T[] };
    },
    async exec(sql: string) {
      await pool.query(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const tx: DbClient = {
          async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
            const res = await client.query(sql, params);
            return { rows: res.rows as R[] };
          },
          async exec(sql: string) {
            await client.query(sql);
          },
        };
        const result = await fn(tx);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

async function createPgliteAdapter(): Promise<DbAdapter> {
  const { PGlite } = await import('@electric-sql/pglite');
  const defaultLocalDir = process.env.VERCEL
    ? '/tmp/secret-santa-pglite'
    : path.join(process.cwd(), '.data', 'pglite');
  const dataDir = process.env.PGLITE_DATA_DIR || defaultLocalDir;

  if (process.env.VERCEL) {
    console.warn(
      'Warning: DATABASE_URL is not set on Vercel; falling back to ephemeral /tmp PGlite storage. Set DATABASE_URL to Supabase PostgreSQL for persistent production data.'
    );
  }

  if (dataDir !== 'memory://') {
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
  }

  const db = new PGlite(dataDir);
  await db.waitReady;

  return {
    kind: 'pglite',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const res = await db.query<T>(sql, params);
      return { rows: res.rows };
    },
    async exec(sql: string) {
      await db.exec(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      return db.transaction(async (txInstance) => {
        const tx: DbClient = {
          async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
            const res = await txInstance.query<R>(sql, params);
            return { rows: res.rows };
          },
          async exec(sql: string) {
            await txInstance.exec(sql);
          },
        };
        return fn(tx);
      });
    },
  };
}

export async function getDb(): Promise<DbAdapter> {
  if (!globalThis.__secretSantaDbPromise) {
    globalThis.__secretSantaDbPromise = (async () => {
      const databaseUrl =
        process.env.DATABASE_URL ||
        process.env.POSTGRES_URL ||
        process.env.POSTGRES_PRISMA_URL ||
        process.env.SUPABASE_DB_URL;
      if (databaseUrl && databaseUrl.trim().length > 0) {
        return createPgAdapter(databaseUrl.trim());
      }
      return createPgliteAdapter();
    })();
  }
  return globalThis.__secretSantaDbPromise;
}
