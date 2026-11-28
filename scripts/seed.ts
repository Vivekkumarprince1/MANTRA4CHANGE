import { getDbPath } from "../src/lib/db.ts";
import { runSeed } from "../src/lib/seed-core.ts";

const counts = runSeed();
console.log(`Seeded SQLite database at ${getDbPath()}:`, counts);
