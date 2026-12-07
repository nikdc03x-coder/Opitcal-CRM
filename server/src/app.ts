import express from "express";
import cors from "cors";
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

import { requireAdmin } from "./middleware/auth";
import { errorHandler } from "./middleware/errorHandler";
import { clientOrigin } from "./config/authConfig";

// Create and configure the CRM application.
const app = express();
app.disable("x-powered-by");
app.disable("etag");
const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 5)
  throw new Error("TRUST_PROXY_HOPS must be between 0 and 5.");
app.set("trust proxy", proxyHops);

const clientUrl = clientOrigin();

// Allow the frontend to send session cookies.
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        origin === clientUrl ||
        (process.env.NODE_ENV !== "production" &&
          /^http:\/\/(localhost|127\.0\.0\.1):517[3-9]$/.test(origin))
      ) {
        callback(null, true);
      } else {
        callback(new Error("CORS blocked"));
      }
    },
    credentials: true,
  }),
);

app.use(express.json({ limit: "1mb" }));
app.use("/api", (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
});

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
