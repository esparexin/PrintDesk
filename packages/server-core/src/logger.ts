export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_WEIGHTS: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY_PATTERN =
  /(secret|token|password|passwd|authkey|api[_-]?key|access[_-]?key|cookie|authorization|uri|otp|filename|email|phone)/i;

const SENSITIVE_STRING_PATTERNS = [
  /mongodb(?:\+srv)?:\/\/[^\s'"]+/gi,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
  /-----BEGIN [A-Z ]+PRIVATE KEY-----[\s\S]*?-----END [A-Z ]+PRIVATE KEY-----/g,
  /[?&](?:s|signature|auth_token|token|X-Amz-Signature|X-Amz-Credential|X-Amz-Security-Token|X-Amz-Algorithm|X-Amz-Date|X-Amz-SignedHeaders)=[^&\s]+/gi,
  /https?:\/\/(?:[a-z0-9.-]+\.)?s3(?:[.-][a-z0-9-]+)*\.amazonaws\.com[^\s'"]*/gi,
  /\/public\/orders\/[A-Za-z0-9_-]{16,}/g,
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
];

function sanitizeString(value: string): string {
  let result = value;
  for (const pattern of SENSITIVE_STRING_PATTERNS) {
    result = result.replace(pattern, '[REDACTED]');
  }
  return result;
}

/**
 * Recursively redacts sensitive keys, connection URIs, signed URLs, and credentials.
 */
export function redactLogValue(value: unknown, seen = new WeakSet<object>()): unknown {
  if (typeof value === 'string') return sanitizeString(value);
  if (value === null || typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    return {
      name: value.name,
      message: sanitizeString(value.message),
    };
  }
  if (seen.has(value)) return '[Circular]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactLogValue(item, seen));
  }

  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    out[key] = SENSITIVE_KEY_PATTERN.test(key) ? '[REDACTED]' : redactLogValue(entry, seen);
  }
  return out;
}

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

export function createLogger(service: 'backend' | 'worker', minLevel: LogLevel = 'info'): Logger {
  function write(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
    if (LOG_WEIGHTS[level] < LOG_WEIGHTS[minLevel]) return;
    const record: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level,
      service,
      message: sanitizeString(message),
    };
    if (meta && Object.keys(meta).length > 0) {
      record['meta'] = redactLogValue(meta);
    }
    const line = `${JSON.stringify(record)}\n`;
    if (level === 'error' || level === 'warn') {
      process.stderr.write(line);
    } else {
      process.stdout.write(line);
    }
  }

  return {
    debug: (message, meta) => write('debug', message, meta),
    info: (message, meta) => write('info', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    error: (message, meta) => write('error', message, meta),
  };
}
