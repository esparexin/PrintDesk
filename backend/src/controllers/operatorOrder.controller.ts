import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import type { Request, Response } from 'express';
import {
  OperatorOrderDetailDtoSchema,
  OperatorOrderListResponseSchema,
  OperatorOrderSseEventSchema,
  OperatorOrderSummaryDtoSchema,
  type OperatorOrderSseEvent,
} from '@printdesk/contracts';
import type { OrderFileRecord, S3AssetStreamResult } from '@printdesk/server-core';
import { buildOrderContentDisposition } from '../services/orderDownload.js';
import type { OperatorOrderService } from '../services/operatorOrder.service.js';
import type { OrderEventsBroker } from '../services/orderEventsBroker.js';
import { getAuthenticatedState } from '../middleware/auth.js';
import {
  applyPrivateNoStoreHeaders,
  assertNotDirectDocumentNavigation,
  asyncHandler,
  readRouteParam,
  sendValidatedJson,
} from './http.js';

const SSE_PING_INTERVAL_MS = 25_000;

function pipeOrderAssetStream(
  res: Response,
  file: OrderFileRecord,
  stream: S3AssetStreamResult,
  dispositionType: 'inline' | 'attachment',
  onStreamOutcome?: (completed: boolean) => void,
): void {
  res.status(stream.statusCode);
  res.setHeader('Content-Type', file.mimeType || stream.contentType);
  res.setHeader(
    'Content-Disposition',
    buildOrderContentDisposition(dispositionType, file.originalFilename),
  );
  if (dispositionType === 'attachment') {
    res.setHeader('X-Content-Type-Options', 'nosniff');
  }
  if (stream.acceptRanges) res.setHeader('Accept-Ranges', stream.acceptRanges);
  if (stream.contentLength !== null) res.setHeader('Content-Length', String(stream.contentLength));
  if (stream.contentRange) res.setHeader('Content-Range', stream.contentRange);

  const nodeStream = toNodeReadable(stream.body);
  let settled = false;
  const finish = (completed: boolean) => {
    if (settled) return;
    settled = true;
    onStreamOutcome?.(completed);
  };
  res.once('finish', () => finish(true));
  if (!res.socket) {
    nodeStream.once('end', () => finish(true));
  }
  res.once('close', () => {
    if (!nodeStream.destroyed) nodeStream.destroy();
    finish(res.writableFinished || res.writableEnded);
  });
  nodeStream.once('error', () => {
    finish(false);
    if (!res.headersSent) res.status(502).end();
    else if (!res.writableEnded) res.end();
  });
  nodeStream.pipe(res);
}

function toNodeReadable(body: unknown): Readable {
  if (body instanceof Readable) return body;
  if (body && typeof (body as { getReader?: unknown }).getReader === 'function') {
    return Readable.fromWeb(body as NodeWebReadableStream<Uint8Array>);
  }
  if (body instanceof Uint8Array || typeof body === 'string') return Readable.from([body]);
  return Readable.from(body as AsyncIterable<Uint8Array>);
}

function writeSseEvent(res: Response, event: OperatorOrderSseEvent): void {
  if (res.writableEnded) return;
  const validated = OperatorOrderSseEventSchema.parse(event);
  res.write(`event: ${validated.type}\ndata: ${JSON.stringify(validated)}\n\n`);
}

/**
 * Creates authenticated shop-scoped Express controllers for operator order management & streaming.
 */
export function createOperatorOrderController(
  operatorService: OperatorOrderService,
  eventsBroker?: OrderEventsBroker,
) {
  return {
    listOrders: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const shopId = readRouteParam(req, 'shopId');
      const result = await operatorService.listShopOrders(shopId, req.query);
      sendValidatedJson(res, 200, OperatorOrderListResponseSchema, result);
    }),

    getOrderDetail: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const detail = await operatorService.getShopOrderDetail(
        readRouteParam(req, 'shopId'),
        readRouteParam(req, 'orderId'),
      );
      sendValidatedJson(res, 200, OperatorOrderDetailDtoSchema, detail);
    }),

    updateOrderStatus: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const { user } = getAuthenticatedState(res);
      const updated = await operatorService.updateShopOrderStatus(
        readRouteParam(req, 'shopId'),
        readRouteParam(req, 'orderId'),
        user.id,
        req.body,
      );
      sendValidatedJson(res, 200, OperatorOrderSummaryDtoSchema, updated);
    }),

    streamOrderFile: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      assertNotDirectDocumentNavigation(req);
      const shopId = readRouteParam(req, 'shopId');
      const { user, context } = getAuthenticatedState(res);
      const fallbackRole = context.memberships.find((m) => m.shopId === shopId)?.role;
      const rawRange = typeof req.headers.range === 'string' ? req.headers.range : undefined;
      const { file, stream } = await operatorService.openShopOrderFileStream(
        shopId,
        readRouteParam(req, 'orderId'),
        readRouteParam(req, 'fileId'),
        rawRange,
        user.id,
        fallbackRole,
      );
      pipeOrderAssetStream(res, file, stream, 'inline');
    }),

    downloadOrderFile: asyncHandler(async (req: Request, res: Response) => {
      applyPrivateNoStoreHeaders(res);
      const shopId = readRouteParam(req, 'shopId');
      const orderId = readRouteParam(req, 'orderId');
      const fileId = readRouteParam(req, 'fileId');
      const { user, context } = getAuthenticatedState(res);
      const fallbackRole = context.memberships.find((m) => m.shopId === shopId)?.role;
      const result = await operatorService.openShopOrderFileDownload({
        shopId,
        orderId,
        fileId,
        actorUserId: user.id,
        ...(fallbackRole ? { fallbackRole } : {}),
      });
      pipeOrderAssetStream(res, result.file, result.stream, 'attachment', (completed) => {
        void operatorService.recordDownloadStreamOutcome({
          shopId,
          orderId,
          fileId,
          actorUserId: result.actorUserId,
          actorRole: result.actorRole,
          completed,
        });
      });
    }),

    streamEvents: (req: Request, res: Response): void => {
      const shopId = readRouteParam(req, 'shopId');
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.flushHeaders?.();

      writeSseEvent(res, {
        type: 'connected',
        shopId,
        timestamp: new Date().toISOString(),
      });

      const unsubscribe = eventsBroker
        ? eventsBroker.subscribe(shopId, (event) => writeSseEvent(res, event))
        : () => undefined;
      const keepalive = globalThis.setInterval(() => {
        if (!res.writableEnded) res.write(': ping\n\n');
      }, SSE_PING_INTERVAL_MS);
      keepalive.unref?.();

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        globalThis.clearInterval(keepalive);
        unsubscribe();
        if (!res.writableEnded) res.end();
      };
      req.once('close', cleanup);
      res.once('close', cleanup);
    },
  };
}
