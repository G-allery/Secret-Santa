declare module 'pg' {
  export interface PoolClient {
    query<R = Record<string, unknown>>(
      text: string,
      values?: unknown[]
    ): Promise<{ rows: R[]; rowCount: number | null }>;
    release(): void;
  }

  export interface PoolConfig {
    connectionString?: string;
    ssl?: boolean | { rejectUnauthorized: boolean };
  }

  export class Pool {
    constructor(config?: PoolConfig);
    query<R = Record<string, unknown>>(
      text: string,
      values?: unknown[]
    ): Promise<{ rows: R[]; rowCount: number | null }>;
    connect(): Promise<PoolClient>;
    end(): Promise<void>;
  }
}
