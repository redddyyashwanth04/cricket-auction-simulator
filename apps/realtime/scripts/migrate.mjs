import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required to run the database migration.");
}

const directory = path.dirname(fileURLToPath(import.meta.url));
const sql = await fs.readFile(
  path.join(directory, "..", "migrations", "001_auction_rooms.sql"),
  "utf8",
);
const pool = new Pool({ connectionString: databaseUrl });

try {
  await pool.query(sql);
  console.log("Auction database schema is up to date.");
} finally {
  await pool.end();
}
