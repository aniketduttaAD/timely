import { sql } from "drizzle-orm";
import { text, integer, sqliteTable, primaryKey, index } from "drizzle-orm/sqlite-core";
import type { AdapterAccountType } from "next-auth/adapters";
import crypto from "crypto";

// --- AUTH.JS REQUIRED TABLES (ADAPTED FOR DRIZZLE ADAPTER) ---

export const users = sqliteTable("user", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").notNull().unique(),
  emailVerified: integer("emailVerified", { mode: "timestamp_ms" }),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
});

export const accounts = sqliteTable(
  "account",
  {
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").$type<AdapterAccountType>().notNull(),
    provider: text("provider").notNull(),
    providerAccountId: text("providerAccountId").notNull(),
    refresh_token: text("refresh_token"),
    access_token: text("access_token"),
    expires_at: integer("expires_at"),
    token_type: text("token_type"),
    scope: text("scope"),
    id_token: text("id_token"),
    session_state: text("session_state"),
  },
  (account) => [primaryKey({ columns: [account.provider, account.providerAccountId] })]
);

export const sessions = sqliteTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expires: integer("expires", { mode: "timestamp_ms" }).notNull(),
});

export const verificationTokens = sqliteTable(
  "verificationToken",
  {
    identifier: text("identifier").notNull(),
    token: text("token").notNull(),
    expires: integer("expires", { mode: "timestamp_ms" }).notNull(),
  },
  (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })]
);

// --- TIMELY SPECIFIC TABLES ---

export const oauthTokens = sqliteTable("oauth_token", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" })
    .unique(),
  encryptedRefreshToken: text("encrypted_refresh_token").notNull(),
  accessToken: text("access_token").notNull(),
  accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp" }).notNull(),
  scopes: text("scopes").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
});

export const linkCodes = sqliteTable(
  "link_code",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    code: text("code").notNull(), // 6-char alphanumeric
    expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
    phoneNumber: text("phone_number"), // set when bot proactively sends verification to user
    status: text("status").notNull().default("pending"), // pending | confirmed | rejected
  },
  (t) => [index("link_code_user_expiry_idx").on(t.userId, t.expiresAt)]
);

export const whatsappLinks = sqliteTable("whatsapp_link", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" })
    .unique(),
  whatsappPhoneNumber: text("whatsapp_phone_number").notNull().unique(),
  linkedAt: integer("linked_at", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
});

export const reminderRules = sqliteTable(
  "reminder_rule",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventId: text("event_id").notNull(),
    channel: text("channel").notNull(), // 'whatsapp' | 'web' | 'both'
    remindBeforeMinutes: integer("remind_before_minutes").notNull(),
    recurrenceData: text("recurrence_data"), // JSON settings for repeats
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [
    index("reminder_rule_user_enabled_idx").on(t.userId, t.enabled),
    index("reminder_rule_user_event_idx").on(t.userId, t.eventId),
  ]
);

export const sentReminders = sqliteTable(
  "sent_reminder",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventId: text("event_id").notNull(),
    remindedAt: integer("reminded_at", { mode: "timestamp" }).notNull(),
  },
  (t) => [index("sent_reminder_user_event_idx").on(t.userId, t.eventId)]
);

export const pushSubscriptions = sqliteTable(
  "push_subscription",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
  },
  (t) => [index("push_sub_user_idx").on(t.userId)]
);

export const studySubjects = sqliteTable(
  "study_subject",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull(),
    schedule: text("schedule"), // JSON block detailing study slots
    active: integer("active", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [index("study_subject_user_idx").on(t.userId)]
);

export const todos = sqliteTable(
  "todo",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    dueDate: integer("due_date", { mode: "timestamp" }),
    completed: integer("completed", { mode: "boolean" }).notNull().default(false),
    completedAt: integer("completed_at", { mode: "timestamp" }),
    googleEventId: text("google_event_id"),
    linkedEventTitle: text("linked_event_title"),
    createdAt: integer("created_at", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
    updatedAt: integer("updated_at", { mode: "timestamp" }).default(sql`(strftime('%s', 'now'))`),
  },
  (t) => [
    index("todo_user_completed_idx").on(t.userId, t.completed),
    index("todo_user_due_date_idx").on(t.userId, t.dueDate),
  ]
);
