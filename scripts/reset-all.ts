/**
 * Wipe local dev artifacts and reset the Turso database to a fresh schema.
 *
 * Usage:
 *   pnpm reset           # interactive confirm
 *   pnpm reset -- --yes  # skip confirm
 *
 * Requires .env.local with TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.
 */
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const ROOT = process.cwd();
const args = process.argv.slice(2);
const skipConfirm = args.includes("--yes") || args.includes("-y");

function getLocalPaths(): string[] {
  const paths = [path.join(ROOT, ".next"), path.join(ROOT, "tsconfig.tsbuildinfo")];
  const authDir = process.env.BAILEYS_AUTH_DIR;
  if (authDir) {
    paths.unshift(path.resolve(ROOT, authDir));
  }
  return paths;
}

function rmrf(target: string) {
  if (!fs.existsSync(target)) {
    console.log(`  skip (missing): ${path.relative(ROOT, target)}`);
    return;
  }
  fs.rmSync(target, { recursive: true, force: true });
  console.log(`  removed: ${path.relative(ROOT, target)}`);
}

async function dropAllTables() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || url.startsWith("file:")) {
    throw new Error("TURSO_DATABASE_URL must be a Turso libsql:// URL.");
  }
  if (!authToken) {
    throw new Error("TURSO_AUTH_TOKEN is required.");
  }

  const client = createClient({ url, authToken });

  const tables = await client.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
  );

  if (tables.rows.length === 0) {
    console.log("  database already empty (no tables)");
    return client;
  }

  await client.execute("PRAGMA foreign_keys = OFF");
  for (const row of tables.rows) {
    const name = String(row.name);
    await client.execute(`DROP TABLE IF EXISTS "${name.replace(/"/g, '""')}"`);
    console.log(`  dropped table: ${name}`);
  }
  await client.execute("PRAGMA foreign_keys = ON");

  return client;
}

async function runMigrations() {
  const url = process.env.TURSO_DATABASE_URL!;
  const authToken = process.env.TURSO_AUTH_TOKEN!;
  const client = createClient({ url, authToken });
  const db = drizzle(client);
  const migrationsFolder = path.join(ROOT, "drizzle");
  await migrate(db, { migrationsFolder });
  console.log("  migrations applied");
}

function confirm(message: string): boolean {
  if (skipConfirm) return true;
  console.log(message);
  console.log("Re-run with --yes to proceed without this prompt.\n");
  try {
    execSync('read -r -p "Type RESET to continue: " answer && [ "$answer" = "RESET" ]', {
      stdio: "inherit",
      shell: "/bin/bash",
    });
    return true;
  } catch {
    return false;
  }
}

async function main() {
  console.log("\nTimely — full reset\n");
  console.log("This will:");
  console.log("  • Delete WhatsApp session dir (BAILEYS_AUTH_DIR — re-scan QR on next dev start)");
  console.log("  • Delete .next build cache");
  console.log("  • DROP ALL TABLES in your Turso database and re-run migrations");
  console.log("  • NOT delete Google Calendar events (those stay in Google)\n");

  if (!confirm("Continue?")) {
    console.log("Aborted.");
    process.exit(0);
  }

  console.log("\n[1/3] Local artifacts");
  for (const p of getLocalPaths()) rmrf(p);

  console.log("\n[2/3] Turso database");
  await dropAllTables();

  console.log("\n[3/3] Re-applying migrations");
  await runMigrations();

  console.log("\nDone. Next steps:");
  console.log("  1. pnpm dev");
  const loginPath = process.env.NEXTAUTH_URL
    ? `${process.env.NEXTAUTH_URL.replace(/\/$/, "")}/login`
    : "/login";
  console.log(`  2. Sign in again at ${loginPath}`);
  console.log("  3. Re-link WhatsApp from the dashboard\n");
}

main().catch((err) => {
  console.error("\nReset failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
