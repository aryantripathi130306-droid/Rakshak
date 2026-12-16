// ─────────────────────────────────────────────────────────────────────────────
// lib/prisma.ts — Singleton PrismaClient with multi-engine routing guard &
// AsyncLocalStorage transaction-bound tenant proxy for PostgreSQL RLS.
// ─────────────────────────────────────────────────────────────────────────────
import { PrismaClient as PrismaClientSqlite } from "@prisma/client";
import { PrismaClient as PrismaClientPg } from "@prisma/client-pg";
import path from "node:path";
import fs from "node:fs";
import { getActiveTenantTx } from "@/lib/tenantContext";

const rawDbUrl = process.env.PG_DATABASE_URL || process.env.DATABASE_URL || "";
const isPostgres = rawDbUrl.startsWith("postgresql://") || rawDbUrl.startsWith("postgres://");

function createClient(): PrismaClientSqlite | PrismaClientPg {
  if (isPostgres) {
    const pgUrl = process.env.PG_DATABASE_URL || process.env.DATABASE_URL;
    return new PrismaClientPg({
      datasources: pgUrl ? { db: { url: pgUrl } } : undefined,
      log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
    });
  }

  let sqliteUrl = process.env.DATABASE_URL;
  const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
  if (isServerless) {
    try {
      const tmpDb = path.join("/tmp", "dev.db");
      const srcDb = path.join(process.cwd(), "prisma", "dev.db");
      if (!fs.existsSync(/*turbopackIgnore: true*/ tmpDb)) {
        if (fs.existsSync(/*turbopackIgnore: true*/ srcDb)) {
          fs.copyFileSync(srcDb, tmpDb);
        }
      }
      if (fs.existsSync(/*turbopackIgnore: true*/ tmpDb)) {
        sqliteUrl = `file:${tmpDb}`;
      }
    } catch (e) {
      console.warn("[lib/prisma] Serverless SQLite /tmp replication note:", e);
    }
  }

  return new PrismaClientSqlite({
    datasources: sqliteUrl ? { db: { url: sqliteUrl } } : undefined,
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClientSqlite | undefined;
};

export const basePrisma: PrismaClientSqlite = (globalForPrisma.prisma ?? createClient()) as unknown as PrismaClientSqlite;

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = basePrisma;
}

/**
 * Request-aware Prisma proxy:
 * When executing inside `withTenantContext()`, all model queries and raw queries
 * automatically run on the active PostgreSQL TransactionClient so RLS policies
 * execute on the exact same connection and transaction.
 */
export const prisma: PrismaClientSqlite = new Proxy(basePrisma, {
  get(target, prop, receiver) {
    const activeTx = getActiveTenantTx() as any;
    if (activeTx) {
      if (prop === "$transaction") {
        return async (arg: any) => {
          const sp = `sp_${Math.random().toString(36).slice(2, 10)}`;
          if (isPostgres) {
            await activeTx.$executeRawUnsafe(`SAVEPOINT ${sp}`);
          }
          try {
            const res =
              typeof arg === "function"
                ? await arg(activeTx)
                : Array.isArray(arg)
                ? await Promise.all(arg)
                : (() => {
                    throw new Error("Unsupported $transaction argument inside active tenant context");
                  })();
            if (isPostgres) {
              await activeTx.$executeRawUnsafe(`RELEASE SAVEPOINT ${sp}`);
            }
            return res;
          } catch (err) {
            if (isPostgres) {
              try {
                await activeTx.$executeRawUnsafe(`ROLLBACK TO SAVEPOINT ${sp}`);
              } catch {}
            }
            throw err;
          }
        };
      }
      if (prop in activeTx) {
        const val = Reflect.get(activeTx, prop, activeTx);
        return typeof val === "function" ? val.bind(activeTx) : val;
      }
    }
    const val = Reflect.get(target, prop, receiver);
    return typeof val === "function" ? val.bind(target) : val;
  },
});

export default prisma;
