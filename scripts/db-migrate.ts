/**
 * Applies Drizzle SQL migrations to Turso.
 * If the database was previously synced via `db:push`, baselines the migration
 * journal so existing tables are not recreated.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const migrationsFolder = path.join(process.cwd(), "drizzle");
const journalPath = path.join(migrationsFolder, "meta/_journal.json");

function loadMigrations() {
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
    entries: { tag: string; when: number; breakpoints: boolean }[];
  };

  return journal.entries.map((entry) => {
    const filePath = path.join(migrationsFolder, `${entry.tag}.sql`);
    const query = fs.readFileSync(filePath, "utf8");
    return {
      tag: entry.tag,
      when: entry.when,
      hash: crypto.createHash("sha256").update(query).digest("hex"),
    };
  });
}

async function main() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || url.startsWith("file:")) {
    throw new Error("TURSO_DATABASE_URL must be a Turso libsql:// URL.");
  }
  if (!authToken) {
    throw new Error("TURSO_AUTH_TOKEN is required.");
  }

  const client = createClient({ url, authToken });
  const db = drizzle(client);

  const migrations = loadMigrations();
  if (migrations.length === 0) {
    throw new Error("No migrations found in drizzle/meta/_journal.json");
  }

  const applied = await client.execute(
    "SELECT id, hash, created_at FROM __drizzle_migrations ORDER BY created_at DESC LIMIT 1"
  );

  if (applied.rows.length === 0) {
    const tables = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'user'"
    );

    if (tables.rows.length > 0) {
      const latest = migrations[migrations.length - 1];
      console.log(
        `[db:migrate] Baselines "${latest.tag}" — schema already exists (likely from db:push).`
      );
      await client.execute({
        sql: "INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)",
        args: [latest.hash, latest.when],
      });
    }
  }

  await migrate(db, { migrationsFolder });
  console.log("[db:migrate] Migrations up to date.");
}

main().catch((err) => {
  console.error("[db:migrate] Failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
