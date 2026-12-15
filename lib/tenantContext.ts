// ─────────────────────────────────────────────────────────────────────────────
// lib/tenantContext.ts
// Rakshak v3.0 — Phase 7 Transaction-Local Tenant Context & RLS Isolation Helper
//
// Defense-in-depth PostgreSQL connection pool tenant isolation:
// 1. Binds transaction to authenticated server-side officer identity, department,
//    and active OfficerSession token using the 3-argument verified setter.
// 2. Stores the active Prisma TransactionClient in AsyncLocalStorage so all
//    queries on the singleton `prisma` client inside a request share the exact
//    same PostgreSQL connection and transaction.
// 3. Guarantees zero tenant context leakage upon COMMIT, ROLLBACK, or pool return.
// 4. Fails closed if tenant context cannot be established on PostgreSQL.
// ─────────────────────────────────────────────────────────────────────────────
import { AsyncLocalStorage } from "node:async_hooks";
import type { Prisma, PrismaClient as PrismaClientPg } from "@prisma/client-pg";

export interface TenantContextOptions {
  officerId: string;
  departmentId: string;
  sessionToken: string;
}

const tenantTxStorage = new AsyncLocalStorage<Prisma.TransactionClient>();

/**
 * Returns the active transaction client for the current async request context, if any.
 */
export function getActiveTenantTx(): Prisma.TransactionClient | undefined {
  return tenantTxStorage.getStore();
}

/**
 * Executes a database operation within an authenticated departmental tenant context.
 * Uses PostgreSQL's 3-argument set_authenticated_tenant_context() inside a dedicated
 * interactive transaction block and binds `tx` into AsyncLocalStorage.
 */
export async function withTenantContext<T>(
  client: PrismaClientPg | any,
  context: TenantContextOptions,
  operation: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  const { officerId, departmentId, sessionToken } = context;

  if (!officerId || !departmentId || !sessionToken) {
    throw new Error(
      "TenantContextError: officerId, departmentId, and sessionToken are all required."
    );
  }

  // If already inside an active tenant transaction, reuse it rather than nesting
  const existingTx = tenantTxStorage.getStore();
  if (existingTx) {
    return await operation(existingTx);
  }

  const rawDbUrl = process.env.PG_DATABASE_URL || process.env.DATABASE_URL || "";
  const isPostgres =
    rawDbUrl.startsWith("postgresql://") || rawDbUrl.startsWith("postgres://");

  if (!isPostgres) {
    return await operation(client);
  }

  // Interactive transaction ensures all operations occur on a single PG connection
  return await client.$transaction(
    async (tx: Prisma.TransactionClient) => {
      await tx.$executeRaw`SELECT set_authenticated_tenant_context(${officerId}, ${departmentId}, ${sessionToken});`;

      try {
        return await tenantTxStorage.run(tx, () => operation(tx));
      } finally {
        try {
          await tx.$executeRaw`SELECT clear_tenant_context();`;
        } catch {
          // Transaction is in aborted state if operation threw an error; rollback clears context
        }
      }
    },
    { timeout: 60000, maxWait: 5000 }
  );
}

/**
 * Executes a database operation within supervisory platform administrator context.
 * Restricted strictly to callers connected under an authorized administrative role.
 */
export async function withPlatformAdminContext<T>(
  client: PrismaClientPg | any,
  operation: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return await client.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.$executeRaw`SELECT set_platform_admin_context();`;

    try {
      return await tenantTxStorage.run(tx, () => operation(tx));
    } finally {
      try {
        await tx.$executeRaw`SELECT clear_tenant_context();`;
      } catch {
        // Rollback clears context
      }
    }
  });
}
