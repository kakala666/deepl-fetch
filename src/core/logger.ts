/**
 * Receives the library's log messages. `console` fits, as does any logger with `debug` and
 * `info` methods. Debug messages contain request and response bodies, never the auth key.
 */
export interface Logger {
  debug(message: string): void;
  info(message: string): void;
}

/** The default logger: discards every message. */
export const silentLogger: Logger = {
  debug() {},
  info() {},
};

function safeStringify(value: unknown): string {
  try {
    return String(value);
  } catch {
    try {
      return JSON.stringify(value) ?? '<unprintable>';
    } catch {
      return '<unprintable>';
    }
  }
}

/** Appends `, key = value` for each argument, as deepl-node formats its log details. */
export function withDetails(message: string, args: Record<string, unknown>): string {
  let detail = '';
  for (const [key, value] of Object.entries(args)) {
    detail += `, ${key} = ${safeStringify(value)}`;
  }
  return message + detail;
}
