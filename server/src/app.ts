import express from "express";
import cors from "cors";
import compression from "compression";
import { rateLimit } from "express-rate-limit";
import fs from "node:fs";
import path from "node:path";

import healthRoutes from "./routes/healthRoutes";
import authRoutes from "./routes/authRoutes";
import accountRoutes, { passwordRoutes } from "./routes/accountRoutes";
import customerRoutes from "./routes/customerRoutes";
import catalogRoutes from "./routes/catalogRoutes";
import dashboardRoutes from "./routes/dashboardRoutes";
import analyticsRoutes from "./routes/analyticsRoutes";

// New manual spectacle order tracking endpoints.
import orderRoutes from "./routes/orderRoutes";
import reminderRoutes from "./routes/reminderRoutes";
import shortLinkRoutes from "./routes/shortLinkRoutes";

import { requireAdmin } from "./middleware/auth";
import { errorHandler } from "./middleware/errorHandler";
import { clientOrigin, isAllowedOrigin } from "./config/authConfig";
import { invalidateReadCache } from "./utils/readCache";

// Create and configure the CRM application.
const app = express();
app.disable("x-powered-by");
app.disable("etag");
app.use(compression({ threshold: 1024 }));
const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 1);
if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 5)
  throw new Error("TRUST_PROXY_HOPS must be between 0 and 5.");
app.set("trust proxy", proxyHops);

// Validate CLIENT_URL eagerly at startup.
clientOrigin();

// Allow the frontend to send session cookies across localhost, LAN, and HTTPS tunnels.
app.use((req, res, next) => {
  const forwardedHost = (req.headers["x-forwarded-host"] as string | undefined)
    ?.split(",")[0]
    ?.trim();
  const requestHost = forwardedHost || req.headers.host;
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin, requestHost)) {
        callback(null, true);
      } else {
        callback(new Error("CORS blocked"));
      }
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["X-Session-Token"],
  })(req, res, next);
});

app.use(
  express.json({
    limit: "1mb",
    verify: (req, _res, buf) => {
      if (req.url?.startsWith("/api/reminders/webhook")) {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString("utf8");
      }
    },
  }),
);
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' https://accounts.google.com/gsi/client",
      "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https://*.googleusercontent.com",
      "connect-src 'self' https://accounts.google.com/gsi/ https://oauth2.googleapis.com",
      "frame-src https://accounts.google.com/gsi/",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  );
  next();
});

app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);
app.use(["/api/customers", "/api/orders", "/api/catalog", "/api/reminders"], (req, res, next) => {
  if (MUTATING_METHODS.has(req.method)) {
    res.on("finish", () => {
      if (res.statusCode < 400) {
        invalidateReadCache();
      }
    });
  }
  next();
});

const shortLinkLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: "Too many short-link requests. Please try again shortly.",
});

// Public short-link redirects (/r/:slug) — mounted outside auth & before SPA catch-all
app.use("/r", shortLinkLimiter, shortLinkRoutes);

// Health checks don't require login.
app.use("/api/health", healthRoutes);

// Login, logout and current Admin session.
app.use("/api/auth", authRoutes);
app.use("/api/auth", passwordRoutes);
app.use("/api/settings", accountRoutes);

// Dashboard statistics require Admin access.
app.use("/api/dashboard", requireAdmin, dashboardRoutes);

// nik - Analytics and CSV exports share the existing authenticated shop access.
app.use("/api/analytics", requireAdmin, analyticsRoutes);

// Customer information and purchase history.
app.use("/api/customers", requireAdmin, customerRoutes);

// Frame and lens catalog.
app.use("/api/catalog", requireAdmin, catalogRoutes);

// Only authenticated admins can manage spectacle orders.
app.use("/api/orders", requireAdmin, orderRoutes);

// WhatsApp Eye-Checkup Reminders (contains public webhook/cron and authenticated endpoints)
app.use("/api/reminders", reminderRoutes);

// Handle unknown API routes.
app.use("/api", (_req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found.",
  });
});

// Serve frontend static build in production if available.
const clientDist = process.env.CLIENT_DIST_PATH || path.resolve(__dirname, "../../client/dist");
if (fs.existsSync(clientDist)) {
  app.use(
    express.static(clientDist, {
      setHeaders: (res, filePath) => {
        if (
          filePath.endsWith("sw.js") ||
          filePath.endsWith("manifest.webmanifest") ||
          filePath.endsWith("index.html")
        ) {
          res.setHeader("Cache-Control", "no-cache");
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      },
    }),
  );
  app.use((_req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(clientDist, "index.html"));
  });
} else {
  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      message: "API route not found.",
    });
  });
}

// Keep error handling last.
app.use(errorHandler);

export default app;
