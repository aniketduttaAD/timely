/**
 * In-memory sliding-window rate limiter.
 * Suitable for single-instance deployments (Railway, Fly.io, Render).
 * For multi-instance or serverless: replace with Upstash Ratelimit + Redis.
 */

interface Window {
  timestamps: number[];
}

const store = new Map<string, Window>();

// Clean up entries older than 5 minutes to prevent unbounded memory growth.
setInterval(
  () => {
    const cutoff = Date.now() - 5 * 60 * 1000;
    for (const [key, window] of store) {
      if (window.timestamps.every((t) => t < cutoff)) {
        store.delete(key);
      }
    }
  },
  5 * 60 * 1000
);

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetMs: number;
}

/**
 * @param key     Unique key per (user, route) — e.g. `${userId}:/api/whatsapp/link`
 * @param limit   Max requests allowed in the window
 * @param windowMs Window size in milliseconds
 */
export function checkRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;

  const entry = store.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);
  store.set(key, entry);

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0];
    return { allowed: false, remaining: 0, resetMs: oldest + windowMs };
  }

  entry.timestamps.push(now);
  return { allowed: true, remaining: limit - entry.timestamps.length, resetMs: now + windowMs };
}
