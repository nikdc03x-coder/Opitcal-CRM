import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

// Load cwd/.env and server/.env (resolved from src/config or dist/config)
// without overriding explicit environment variables from Cloud Run, Docker, or the shell.
const candidates = [path.resolve(process.cwd(), ".env"), path.resolve(__dirname, "../../.env")];

const existing = Array.from(new Set(candidates)).filter((filePath) => fs.existsSync(filePath));
if (existing.length > 0) {
  dotenv.config({ path: existing, quiet: true });
}
