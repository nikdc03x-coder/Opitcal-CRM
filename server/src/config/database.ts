import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { databasePoolConfig } from "./databaseConfig";

// One lazy pool for the process, shared by API services and maintenance scripts.
// Prisma owns this adapter's pool and closes it on $disconnect().
const adapter = new PrismaPg(databasePoolConfig(), {
  onPoolError: (err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    const code = (err as any)?.code;

    // Routine serverless idle connection recycling by Neon / PgBouncer
    const isRoutineIdleDrop =
      code === "57P01" ||
      code === "ECONNRESET" ||
      /Connection terminated unexpectedly|read ECONNRESET|socket closed|ended by the other party|timeout/i.test(
        message,
      );

    if (isRoutineIdleDrop) {
      // Normal for Neon serverless when pooling drops inactive sockets.
      // node-postgres automatically evicts the dead connection and reconnects on demand.
      if (process.env.DEBUG_NEON_POOL === "true") {
        console.info(
          "[db:neon] Idle connection closed by serverless pooler; will reconnect on demand.",
        );
      }
      return;
    }

    console.warn(`[db:neon] Pool connection notification: ${message}`);
  },
});
const TRANSIENT_DB_CODES = new Set([
  "P1001",
  "P1002",
  "P1008",
  "P1017",
  "P2024",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "57P01",
  "57P02",
  "57P03",
  "08000",
  "08003",
  "08006",
]);

const TRANSIENT_DB_PATTERN =
  /server has closed the connection|connection terminated|read ECONNRESET|ECONNRESET|ETIMEDOUT|socket closed|ended by the other party|timeout exceeded when trying to connect|query read timeout|connection timeout|client has encountered a connection error/i;

const RETRY_DELAYS_MS = [500, 1500, 3000];

export function extractDbErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const err = error as Record<string, any>;
  return (
    err.code ??
    err.errorCode ??
    err.cause?.code ??
    err.cause?.originalCode ??
    err.meta?.driverAdapterError?.cause?.originalCode ??
    err.meta?.driverAdapterError?.cause?.code
  );
}

export function isTransientDbError(error: unknown): boolean {
  const code = extractDbErrorCode(error);
  if (typeof code === "string" && TRANSIENT_DB_CODES.has(code)) {
    return true;
  }
  const message =
    error instanceof Error
      ? `${error.message} ${String((error as any).cause?.message ?? "")}`
      : String(error ?? "");
  return TRANSIENT_DB_PATTERN.test(message);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const basePrisma = new PrismaClient({ adapter });

export const prisma = basePrisma.$extends({
  query: {
    $allModels: {
      async $allOperations({ operation, model, args, query }) {
        let lastError: unknown;
        for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
          try {
            return await query(args);
          } catch (error) {
            lastError = error;
            if (!isTransientDbError(error) || attempt === RETRY_DELAYS_MS.length) {
              throw error;
            }
            const delay = RETRY_DELAYS_MS[attempt];
            console.warn(
              `[db:retry] Transient DB error (${extractDbErrorCode(error) ?? "SOCKET_DROP"}) on ${model}.${operation}; retrying in ${delay}ms (attempt ${attempt + 1}/${RETRY_DELAYS_MS.length})`,
            );
            await sleep(delay);
          }
        }
        throw lastError;
      },
    },
  },
}) as unknown as PrismaClient;

export async function warmUpDatabase(): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return;
    } catch (error) {
      lastError = error;
      if (!isTransientDbError(error) || attempt === RETRY_DELAYS_MS.length) {
        throw error;
      }
      const delay = RETRY_DELAYS_MS[attempt];
      console.warn(
        `[db:warmup] NeonDB waking up (${extractDbErrorCode(error) ?? "CONNECT_TIMEOUT"}); retrying in ${delay}ms (attempt ${attempt + 1}/${RETRY_DELAYS_MS.length})`,
      );
      await sleep(delay);
    }
  }
  throw lastError;
}
