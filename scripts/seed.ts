import fs from "node:fs";
import path from "node:path";
import { closeDbPool, getDbPath, isPostgresConfigured } from "../src/lib/db.ts";
import { runSeed } from "../src/lib/seed-core.ts";

// Load .env if present when running CLI script directly
const envPath = path.join(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

const counts = await runSeed();
const target = isPostgresConfigured()
  ? "PostgreSQL (DATABASE_URL)"
  : `SQLite (${getDbPath()})`;
console.log(`Seeded ${target}:`, counts);
await closeDbPool();
