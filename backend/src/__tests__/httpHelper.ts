import http from 'node:http';
import type { Socket } from 'node:net';
import { PassThrough } from 'node:stream';
import type { createApp } from '../app.js';

export interface InvokeAppResult {
  status: number;
  headers: http.OutgoingHttpHeaders;
  setCookieHeader: string;
  rawBody: () => Buffer;
  json: <T = unknown>() => T;
}

/**
 * Invokes the Express application in-process without opening network sockets.
 */
export async function invokeApp(
  app: ReturnType<typeof createApp>,
  method: string,
  url: string,
  options: { headers?: Record<string, string>; body?: unknown } = {},
): Promise<InvokeAppResult> {
  const socket = new PassThrough() as unknown as Socket;
  const req = new http.IncomingMessage(socket);
  req.method = method;
  req.url = url;
  const headers: Record<string, string> = { ...options.headers };

  let payloadBuffer: Buffer | null = null;
  if (options.body !== undefined) {
    payloadBuffer = Buffer.isBuffer(options.body)
      ? options.body
      : typeof options.body === 'string'
        ? Buffer.from(options.body, 'utf8')
        : Buffer.from(JSON.stringify(options.body), 'utf8');
    headers['content-type'] = headers['content-type'] ?? 'application/json';
    headers['content-length'] = String(payloadBuffer.length);
  }
  req.headers = headers;

  const res = new http.ServerResponse(req);
  const chunks: Buffer[] = [];
  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  res.write = ((chunk: unknown, ...rest: unknown[]) => {
    if (chunk !== undefined) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return (origWrite as (...args: unknown[]) => boolean)(chunk, ...rest);
  }) as typeof res.write;

  await new Promise<void>((resolve) => {
    res.end = ((chunk?: unknown, ...rest: unknown[]) => {
      if (chunk !== undefined && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const result = (origEnd as (...args: unknown[]) => typeof res)(chunk, ...rest);
      resolve();
      return result;
    }) as typeof res.end;

    app(req, res);
    setImmediate(() => {
      if (payloadBuffer) {
        req.push(payloadBuffer);
      }
      req.push(null);
    });
  });

  const outHeaders = res.getHeaders();
  const rawSetCookie = outHeaders['set-cookie'];
  const setCookieHeader = Array.isArray(rawSetCookie)
    ? rawSetCookie.join('; ')
    : (rawSetCookie ?? '');

  return {
    status: res.statusCode,
    headers: outHeaders,
    setCookieHeader,
    rawBody: () => Buffer.concat(chunks),
    json: <T = unknown>() => JSON.parse(Buffer.concat(chunks).toString('utf8')) as T,
  };
}

export function fillRouteParams(template: string, params: Record<string, string>): string {
  return Object.entries(params).reduce((acc, [k, v]) => acc.replace(`:${k}`, v), template);
}
