import { prisma } from "../config/database";

// Service layer: prepare the information returned by
// our backend health check.

export function getHealthStatus() {
  return {
    success: true,
    message: "Optical CRM backend is working!",
    status: "healthy",
    timestamp: new Date().toISOString(),
  };
}

export async function getDatabaseHealth(): Promise<{
  ok: boolean;
  latencyMs?: number;
}> {
  const startedAt = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, latencyMs: Date.now() - startedAt };
  } catch {
    return { ok: false };
  }
}
