import type { Request, RequestHandler } from "express";

import { getAdminSession, getCachedAdminSession } from "../services/authService";
import {
  clearSessionCookies,
  readBearerToken,
  readRawSessionCookie,
  readSessionCookie,
  setReadProof,
  setSessionCookies,
  validReadProof,
} from "../utils/sessionCookie";
import { isAllowedOrigin } from "../config/authConfig";
import { HttpError } from "../utils/errors";

// Verify request origin for operations that change data.
export function validOrigin(req: Request): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return true;
  }

  const origin = req.headers.origin;
  if (!origin) {
    return false;
  }

  const forwardedHost = (req.headers["x-forwarded-host"] as string | undefined)
    ?.split(",")[0]
    ?.trim();
  const requestHost = forwardedHost || req.headers.host;

  return isAllowedOrigin(origin, requestHost);
}

export const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
  next(validOrigin(req) ? undefined : new HttpError("Untrusted request origin.", 403));
};

// Reuse this middleware for customer and catalog APIs.
export const requireAdmin: RequestHandler = async (req, res, next) => {
  // Block untrusted requests that modify CRM data.
  if (!validOrigin(req)) {
    res.status(403).json({
      success: false,
      message: "Untrusted request origin.",
    });
    return;
  }

  try {
    // Authenticate using the shared cookie helper.
    const token = readSessionCookie(req);
    if (validReadProof(req, token)) {
      const cached = getCachedAdminSession(token);
      if (cached) {
        res.locals.adminId = cached.id;
        res.locals.adminRole = cached.role;
        res.locals.adminUsername = cached.username;
        next();
        return;
      }
    }
    const isRead = req.method === "GET" || req.method === "HEAD";
    const isBearerFallback = !readRawSessionCookie(req) && Boolean(readBearerToken(req));
    const admin = await getAdminSession(token, {
      bypassCache: !(isRead && isBearerFallback),
    });

    if (!admin || !token) {
      clearSessionCookies(res, req);
      res.status(401).json({
        success: false,
        message: "Admin login required.",
      });
      return;
    }

    if (admin.renewed) {
      setSessionCookies(res, token, admin.expiresAt, req);
    } else {
      setReadProof(res, token, admin.expiresAt, Date.now(), req);
    }
    res.locals.adminId = admin.id;
    res.locals.adminRole = admin.role;
    res.locals.adminUsername = admin.username;
    next();
  } catch (error) {
    next(error);
  }
};
