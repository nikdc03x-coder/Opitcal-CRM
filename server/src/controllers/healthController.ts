import { Request, Response } from "express";
import { hasValidJobSecret } from "../config/authConfig";
import { getAdminSession, getCachedAdminSession } from "../services/authService";
import { getDatabaseHealth, getHealthStatus } from "../services/healthService";
import { readSessionCookie, validReadProof } from "../utils/sessionCookie";

// Controller: receive the request and return
// the response prepared by the service.
export function healthCheck(_req: Request, res: Response) {
  const result = getHealthStatus();

  res.status(200).json(result);
}

export async function databaseHealthCheck(req: Request, res: Response): Promise<void> {
  res.setHeader("Cache-Control", "no-store");

  let authorized = hasValidJobSecret(req.headers.authorization);
  if (!authorized) {
    const token = readSessionCookie(req);
    if (validReadProof(req, token) && getCachedAdminSession(token)) {
      authorized = true;
    } else {
      const admin = await getAdminSession(token, { bypassCache: true });
      authorized = Boolean(admin);
    }
  }

  if (!authorized) {
    res.status(401).json({ success: false, message: "Authentication required." });
    return;
  }

  const dbStatus = await getDatabaseHealth();
  if (!dbStatus.ok) {
    res.status(503).json({ status: "error", db: "disconnected" });
    return;
  }

  res.status(200).json({ status: "ok", db: "connected", latencyMs: dbStatus.latencyMs });
}
