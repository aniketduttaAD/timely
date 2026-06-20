# Timely

Google Calendar and tasks, unified with WhatsApp reminders. Sign in with Google, manage your schedule on the web, and get nudges on WhatsApp when it matters.

## Features

**Calendar** — Full month/week/day views synced with Google Calendar. Create, edit, and delete events. Set per-event reminders (WhatsApp, web, or both).

**Tasks** — Todo list with due dates and filters (active, today, upcoming, done). Link tasks to calendar events.

**Dashboard** — Today’s agenda, upcoming events, and quick task overview in one place.

**Study planner** — Define subjects with weekly time slots and auto-schedule study blocks into Google Calendar for the next 7 days.

**Reminders** — Background scheduler sends WhatsApp messages before events based on your rules.

**WhatsApp bot** — Link your number from the dashboard, then use commands like `today`, `upcoming`, `search`, `todo`, `event`, `done`, and `help` to manage your schedule from chat.

**Auth** — Google OAuth via NextAuth. OAuth refresh tokens encrypted at rest.

## Tech stack

Next.js 16 · React 19 · NextAuth v5 · Turso (libSQL) · Drizzle ORM · Google Calendar API · Baileys (WhatsApp) · Tailwind CSS · shadcn/ui

## Prerequisites

- Node.js 20+
- [pnpm](https://pnpm.io)
- [Turso](https://turso.tech) database
- Google Cloud project with Calendar API enabled and OAuth credentials

## Setup

```bash
# 1. Install dependencies
pnpm install
pnpm approve-builds --all   # first time only, if prompted
pnpm install

# 2. Environment variables
cp .env.example .env.local
# Fill in all values — see table below

# 3. Database
pnpm db:migrate

# 4. Run locally
pnpm dev
```

On first start, scan the WhatsApp QR code printed in the terminal. Session files are stored in `BAILEYS_AUTH_DIR`.

## Environment variables

| Variable                     | Required | Description                                   |
| ---------------------------- | -------- | --------------------------------------------- |
| `NEXTAUTH_SECRET`            | Yes      | `openssl rand -base64 32`                     |
| `NEXTAUTH_URL`               | Yes      | App URL (e.g. `http://localhost:3000` in dev) |
| `GOOGLE_CLIENT_ID`           | Yes      | Google OAuth client ID                        |
| `GOOGLE_CLIENT_SECRET`       | Yes      | Google OAuth client secret                    |
| `TOKEN_ENCRYPTION_KEY`       | Yes      | `openssl rand -hex 32` (64 hex chars)         |
| `TURSO_DATABASE_URL`         | Yes      | Turso `libsql://…` URL                        |
| `TURSO_AUTH_TOKEN`           | Yes      | Turso auth token                              |
| `BAILEYS_AUTH_DIR`           | Yes      | Directory for WhatsApp session files          |
| `DISABLE_WHATSAPP_CLIENT`    | No       | Set to `true` to skip Baileys startup         |
| `DISABLE_REMINDER_SCHEDULER` | No       | Set to `true` to skip reminder cron           |

**Google OAuth:** enable the Calendar API and add your redirect URI (`{NEXTAUTH_URL}/api/auth/callback/google`).

## Scripts

| Command           | Description                             |
| ----------------- | --------------------------------------- |
| `pnpm dev`        | Start dev server                        |
| `pnpm build`      | Production build                        |
| `pnpm start`      | Start production server                 |
| `pnpm db:migrate` | Apply database migrations               |
| `pnpm db:push`    | Push schema directly (dev shortcut)     |
| `pnpm db:studio`  | Open Drizzle Studio                     |
| `pnpm reset`      | Wipe local artifacts and reset Turso DB |

## Docker / Cloud Run

```bash
docker build -t timely .
docker run --rm -p 8080:8080 timely
```

For Cloud Run, prefer injecting env vars at deploy time instead of baking secrets into the image:

```bash
gcloud run deploy timely \
  --source . \
  --port 8080 \
  --env-vars-file .env.local
```

Set `NEXTAUTH_URL` to your Cloud Run URL and add it to Google OAuth authorized redirect URIs.

> **Note:** Cloud Run containers have ephemeral storage. WhatsApp sessions in `BAILEYS_AUTH_DIR` are lost on redeploy unless you mount persistent storage.
