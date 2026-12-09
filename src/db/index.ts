import { AsyncLocalStorage } from "node:async_hooks";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const FALLBACK_URL = "postgresql://postgres:postgres@localhost:5432/nomresaz_placeholder";
const ALS_SYMBOL = Symbol.for("nomresaz.dbRequestStorage");

type DbStore = {
  getPool: () => Pool;
  getDb: () => NodePgDatabase;
  close: () => Promise<void>;
};

const globalForDb = globalThis as typeof globalThis & {
  [ALS_SYMBOL]?: AsyncLocalStorage<DbStore>;
  __arenaNextJsPostgresqlPool?: Pool;
  __arenaNextJsPostgresqlDb?: NodePgDatabase;
};

const requestStorage: AsyncLocalStorage<DbStore> =
  globalForDb[ALS_SYMBOL] ?? (globalForDb[ALS_SYMBOL] = new AsyncLocalStorage<DbStore>());

function getDefaultDatabaseUrl() {
  return process.env.DATABASE_URL || FALLBACK_URL;
}

function getFallbackStore(): DbStore {
  if (!globalForDb.__arenaNextJsPostgresqlPool || !globalForDb.__arenaNextJsPostgresqlDb) {
    const p = new Pool({
      connectionString: getDefaultDatabaseUrl(),
      max: 10,
      idleTimeoutMillis: 10_000,
    });
    globalForDb.__arenaNextJsPostgresqlPool = p;
    globalForDb.__arenaNextJsPostgresqlDb = drizzle(p);
  }
  const p = globalForDb.__arenaNextJsPostgresqlPool;
  const d = globalForDb.__arenaNextJsPostgresqlDb;
  return {
    getPool: () => p,
    getDb: () => d,
    close: async () => {},
  };
}

function getActiveStore(): DbStore {
  return requestStorage.getStore() ?? getFallbackStore();
}

export async function runWithRequestDb<T>(
  connectionString: string | undefined,
  fn: () => Promise<T>,
): Promise<{ result: T; close: () => Promise<void> }> {
  const url = connectionString || getDefaultDatabaseUrl();
  let reqPool: Pool | null = null;
  let reqDb: NodePgDatabase | null = null;

  const store: DbStore = {
    getPool: () => {
      if (!reqPool) {
        reqPool = new Pool({
          connectionString: url,
          max: 1,
          connectionTimeoutMillis: 10_000,
          idleTimeoutMillis: 5_000,
        });
        reqPool.on("error", () => {});
      }
      return reqPool;
    },
    getDb: () => {
      if (!reqDb) {
        reqDb = drizzle(store.getPool());
      }
      return reqDb;
    },
    close: async () => {
      if (reqPool) {
        const p = reqPool;
        reqPool = null;
        reqDb = null;
        await p.end().catch(() => {});
      }
    },
  };

  const result = await requestStorage.run(store, fn);
  return { result, close: store.close };
}

export const pool = new Proxy({} as Pool, {
  get(_target, prop) {
    const active = getActiveStore().getPool();
    const val = Reflect.get(active, prop, active);
    return typeof val === "function" ? val.bind(active) : val;
  },
});

export const db = new Proxy({} as NodePgDatabase, {
  get(_target, prop) {
    const active = getActiveStore().getDb();
    const val = Reflect.get(active, prop, active);
    return typeof val === "function" ? val.bind(active) : val;
  },
});
