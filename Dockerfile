# Timely — Cloud Run / container image
# Build:  docker build -t timely .
# Run:    docker run --rm -p 8080:8080 timely

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@11.4.0 --activate

# --- install dependencies (with approved native builds) ---
FROM base AS deps
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
RUN pnpm approve-builds --all
RUN pnpm install --frozen-lockfile

# --- build Next.js app ---
FROM base AS build
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Local env file (gitignored). Required at build time if you add NEXT_PUBLIC_* vars later.
# For Cloud Run, prefer: gcloud run deploy ... --env-vars-file .env
COPY .env .env

RUN pnpm build

# --- production runtime ---
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=8080

COPY --from=build /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/.env .env

EXPOSE 8080

CMD ["pnpm", "start"]
