import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import * as schema from "./schema";

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url) {
  throw new Error(
    "TURSO_DATABASE_URL is required. Create a database at https://turso.tech and set libsql://… in .env.local."
  );
}

if (url.startsWith("file:")) {
  throw new Error(
    "Local file databases (file:local.db) are not supported. Set TURSO_DATABASE_URL to your Turso libsql:// URL."
  );
}

if (!authToken) {
  throw new Error(
    "TURSO_AUTH_TOKEN is required. Create a token in the Turso dashboard and add it to .env.local."
  );
}

export const client = createClient({
  url,
  authToken,
});

export const db = drizzle({ client, schema });
export type DbClient = typeof db;
export type DbTransaction = Parameters<Parameters<DbClient["transaction"]>[0]>[0];
