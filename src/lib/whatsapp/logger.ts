type BaileysLogger = {
  level: string;
  child: (obj: Record<string, unknown>) => BaileysLogger;
  trace: (obj: unknown, msg?: string) => void;
  debug: (obj: unknown, msg?: string) => void;
  info: (obj: unknown, msg?: string) => void;
  warn: (obj: unknown, msg?: string) => void;
  error: (obj: unknown, msg?: string) => void;
};

function noop(): void {
  /* quiet */
}

function log(method: "warn" | "error" | "info" | "debug", obj: unknown, msg?: string): void {
  const prefix = "[Baileys]";
  if (msg) console[method](prefix, msg, obj);
  else if (obj !== undefined) console[method](prefix, obj);
}

function createLogger(level: string): BaileysLogger {
  const verbose = level === "debug" || level === "trace";
  return {
    level,
    child: () => createLogger(level),
    trace: verbose ? (obj, msg) => log("debug", obj, msg) : noop,
    debug: verbose ? (obj, msg) => log("debug", obj, msg) : noop,
    info: (obj, msg) => log("info", obj, msg),
    warn: (obj, msg) => log("warn", obj, msg),
    error: (obj, msg) => log("error", obj, msg),
  };
}

export const baileysLogger = createLogger(
  process.env.NODE_ENV === "development" ? "debug" : "warn"
);
