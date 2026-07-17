// Apply db/schema.sql to the database in DATABASE_URL.
// Run with: npm run db:init
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { query, pool } from "../src/lib/db.js";

const here = dirname(fileURLToPath(import.meta.url));

const sql = await readFile(join(here, "..", "db", "schema.sql"), "utf8");
await query(sql);
console.log("Schema applied.");
await pool().end();
