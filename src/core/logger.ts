export interface Logger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

function formatMeta(meta?: Record<string, unknown>) {
  if (!meta || Object.keys(meta).length === 0) {
    return "";
  }

  return ` ${JSON.stringify(meta)}`;
}

export function createConsoleLogger(scope: string): Logger {
  return {
    info(message, meta) {
      console.info(`[${scope}] ${message}${formatMeta(meta)}`);
    },
    warn(message, meta) {
      console.warn(`[${scope}] ${message}${formatMeta(meta)}`);
    },
    error(message, meta) {
      console.error(`[${scope}] ${message}${formatMeta(meta)}`);
    }
  };
}

