import "./config/loadEnv";
import dns from "node:dns";
import app from "./app";
import { prisma, warmUpDatabase } from "./config/database";
import { sessionSecret } from "./config/authConfig";
import { extractErrorCode, logError } from "./utils/logError";
import { getShopId } from "./services/shopService";
import { getPublicAppBaseUrl } from "./services/shortLinkService";

// Prefer IPv4 DNS resolution on Windows/container hosts to prevent IPv6 ETIMEDOUT to NeonDB.
dns.setDefaultResultOrder("ipv4first");

// Read the port from the environment (Cloud Run injects PORT=8080).
const defaultPort = process.env.NODE_ENV === "production" ? 8080 : 5000;
const PORT = Number(process.env.PORT) || defaultPort;
const HOST = process.env.HOST ?? "0.0.0.0";
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535)
  throw new Error("PORT must be between 1 and 65535.");
sessionSecret();

// Start the backend server bound to 0.0.0.0 for Cloud Run / container networking.
const server = app.listen(PORT, HOST, () => {
  console.log(`Optical CRM API running on http://${HOST}:${PORT}`);
  console.log(`Health: http://localhost:${PORT}/api/health`);
  if (process.env.NODE_ENV === "production") {
    const publicApp = getPublicAppBaseUrl();
    if (publicApp.isLocalhost) {
      console.warn(
        `[config:warn] PUBLIC_APP_URL is unset or points to localhost (${publicApp.baseUrl}). WhatsApp /r/review and /r/insta short links require your live HTTPS .ai.studio URL.`,
      );
    }
  }
  // Warm NeonDB pool with SELECT 1 (retried) then cache the shop ID, without blocking health checks.
  void warmUpDatabase()
    .then(() => getShopId())
    .catch((error) => {
      const code = extractErrorCode(error);
      const message = error instanceof Error ? error.message : String(error ?? "");
      if (code === "P2021" || code === "P2022" || message.includes("CRM shop not found")) {
        console.error(
          "[db:setup] Database schema or shop is missing on the configured NeonDB. Run: npm run db:setup",
        );
      }
      logError("Database startup warm-up failed", error);
    });
});

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  const timeout = setTimeout(() => process.exit(1), 15000);
  timeout.unref();
  server.close(async () => {
    try {
      await prisma.$disconnect();
    } catch (error) {
      logError("Database shutdown failed", error);
      process.exitCode = 1;
    } finally {
      clearTimeout(timeout);
    }
  });
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
