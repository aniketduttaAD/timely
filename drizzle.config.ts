import { defineConfig } from "drizzle-kit";

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url || url.startsWith("file:")) {
  throw new Error(
    "Set TURSO_DATABASE_URL to your Turso libsql:// URL (file:local.db is not supported)."
  );
}

if (!authToken) {
  throw new Error("Set TURSO_AUTH_TOKEN for drizzle-kit commands.");
}

export default defineConfig({
  dialect: "turso",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url,
    authToken,
  },
});
