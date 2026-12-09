import "./src/config/loadEnv";
import { defineConfig } from "prisma/config";
import { migrationUrl } from "./src/config/databaseConfig";

const isPrismaGenerate = process.argv.some((arg) => arg === "generate");

export default defineConfig({
  // Location of our PostgreSQL database schema.
  schema: "src/models/schema.prisma",

  // Location of migration files and seed script.
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },

  // Read database credentials from .env (skipped during `prisma generate` in Docker builds).
  ...(!isPrismaGenerate || process.env.DIRECT_URL
    ? {
        datasource: {
          url: migrationUrl(),
        },
      }
    : {}),
});
