import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BACKGROUND_SPEC,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  LayoutPlacementSchema,
  type OperatorOrderDetailDto,
  type SavedLayoutDetailDto,
} from '@printdesk/contracts';
import { PhotoEditorWorkspace } from '../components/editor/PhotoEditorWorkspace';
import { AdjustmentWorkerPool } from '../lib/editor/adjustmentWorkerClient';
import {
  createInitialEditorSnapshot,
  DEFAULT_SHEET_CANVAS,
  saveEditorLayoutDocument,
} from '../lib/editor/editorDocHelpers';
import { EditorImageResourcePool } from '../lib/editor/imageResourcePool';

const ORDER: OperatorOrderDetailDto = {
  id: 'ord_ed_1',
  shopId: 'shop_1',
  orderNumber: 'PD-1055',
  customerName: 'Lakshmi',
  status: 'RECEIVED',
  downloadAuthorized: false,
  downloadConsentUpdatedAt: null,
  filesCount: 2,
  storageCleanupStatus: 'NONE',
  uploadCompletedAt: '2026-12-12T08:00:00.000Z',
  expiresAt: '2026-12-13T08:00:00.000Z',
  createdAt: '2026-12-12T08:00:00.000Z',
  printInstructions: '8 passport copies, clean edges',
  files: [
    {
      id: 'f_img',
      assetId: 'as_img',
      originalFilename: 'portrait.jpg',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 42_000,
      stage: 'originals',
      scanStatus: 'CLEAN',
      failureReason: null,
    },
    {
      id: 'f_pdf',
      assetId: 'as_pdf',
      originalFilename: 'doc.pdf',
      extension: 'pdf',
      mimeType: 'application/pdf',
      sizeBytes: 98_000,
      stage: 'originals',
      scanStatus: 'CLEAN',
      failureReason: null,
    },
  ],
};

describe('PR 09.2 centralized photo editor, saved layouts, workers, and expiry locks', () => {
  it('initializes placements from images or reopened saved layouts without duplicating assets', () => {
    const pool = new EditorImageResourcePool();
    const fromFiles = createInitialEditorSnapshot([ORDER.files[0]!], pool, null);
    expect(fromFiles.items).toHaveLength(1);
    expect(fromFiles.items[0]?.assetId).toBe('as_img');

    const savedLayout: SavedLayoutDetailDto = {
      id: 'lay_1',
      shopId: 'shop_1',
      orderId: 'ord_ed_1',
      name: 'Passport Sheet',
      printStatus: 'PENDING_PRINT',
      pageCount: 1,
      itemsCount: 1,
      lastPrintedAt: null,
      createdAt: ORDER.createdAt,
      updatedAt: ORDER.createdAt,
      canvas: DEFAULT_SHEET_CANVAS,
      items: [
        {
          id: 'itm_saved',
          fileId: 'f_img',
          assetId: 'as_img',
          pageIndex: 0,
          xMm: 5,
          yMm: 5,
          widthMm: 35,
          heightMm: 45,
          zIndex: 0,
          transform: DEFAULT_IMAGE_TRANSFORM,
          adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
        },
      ],
    };
    const reopened = createInitialEditorSnapshot([], pool, savedLayout);
    expect(reopened.items[0]?.id).toBe('itm_saved');
    pool.disposeAll();
  });

  it('processes worker fallback safely and locks expired editors without persistence leaks', async () => {
    const workerPool = new AdjustmentWorkerPool();
    const rgba = new Uint8ClampedArray([100, 100, 100, 255]);
    const out = await workerPool.process(rgba, 1, 1, {
      ...DEFAULT_IMAGE_ADJUSTMENTS,
      brightness: 20,
    });
    expect(out[0]).toBeGreaterThan(100);
    workerPool.terminateAll();

    const expiredHtml = renderToStaticMarkup(
      createElement(PhotoEditorWorkspace, {
        shopId: 'shop_1',
        order: { ...ORDER, expiresAt: '2026-12-12T07:00:00.000Z' },
        initialFiles: [ORDER.files[0]!],
        initialLayout: null,
        nowMs: Date.UTC(2026, 11, 12, 10, 0, 0),
        onSaved: () => undefined,
        onClose: () => undefined,
      }),
    );
    expect(expiredHtml).toContain('Order expired. Editor locked');

    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'lay_2',
          shopId: 'shop_1',
          orderId: 'ord_ed_1',
          name: 'Sheet 2',
          printStatus: 'PENDING_PRINT',
          pageCount: 1,
          itemsCount: 1,
          lastPrintedAt: null,
          createdAt: ORDER.createdAt,
          updatedAt: ORDER.createdAt,
          canvas: DEFAULT_SHEET_CANVAS,
          items: [],
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchSpy);
    const pool = new EditorImageResourcePool();
    const baseSnapshot = createInitialEditorSnapshot([ORDER.files[0]!], pool, null);
    await saveEditorLayoutDocument({
      shopId: 'shop_1',
      orderId: 'ord_ed_1',
      orderNumber: 'PD-1055',
      layoutId: null,
      layoutName: 'Sheet 2',
      doc: {
        canvasSpec: DEFAULT_SHEET_CANVAS,
        items: [
          LayoutPlacementSchema.parse({
            ...baseSnapshot.items[0]!,
            id: 'itm_bg_1',
            background: {
              ...DEFAULT_BACKGROUND_SPEC,
              mode: 'solid',
              fillColor: '#dbeafe',
              brushStrokes: [{ mode: 'keep', radiusNorm: 0.04, points: [{ x: 0.5, y: 0.4 }] }],
            },
          }),
        ],
      },
      asNew: true,
    });
    pool.disposeAll();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const bodyText = String(fetchSpy.mock.calls[0]?.[1]?.body ?? '');
    expect(bodyText).toContain('#dbeafe');
    vi.restoreAllMocks();
  });
});
