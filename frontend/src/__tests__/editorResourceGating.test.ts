import { afterEach, describe, expect, it, vi } from 'vitest';
import * as nativePrintRunner from '../lib/print/nativePrintRunner';
import {
  DEFAULT_BACKGROUND_SPEC,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import { AdjustmentWorkerPool } from '../lib/editor/adjustmentWorkerClient';
import { renderSheetPageCanvas } from '../lib/editor/canvasRenderer';
import { DEFAULT_SHEET_CANVAS } from '../lib/editor/editorDocHelpers';
import {
  EditorImageResourcePool,
  type LoadedEditorSourceAsset,
} from '../lib/editor/imageResourcePool';
import { printComposedSheetViaNativeDialog } from '../lib/editor/sheetPrintExport';

function makeCanvasMock() {
  const fns = [
    'fillRect',
    'save',
    'translate',
    'rotate',
    'scale',
    'drawImage',
    'restore',
    'putImageData',
    'beginPath',
    'rect',
    'clip',
    'moveTo',
    'lineTo',
    'stroke',
  ] as const;
  const ctx = {
    ...Object.fromEntries(fns.map((name) => [name, vi.fn()])),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    imageSmoothingEnabled: false,
    imageSmoothingQuality: 'low',
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(64) })),
  };
  return {
    width: 0,
    height: 0,
    ctx,
    getContext: () => ctx,
    toBlob: (cb: (b: Blob | null) => void) => cb(new Blob(['png'], { type: 'image/png' })),
  };
}

function makePlacement(id: string, pageIndex: number, solidBg = false): LayoutPlacement {
  return {
    id,
    fileId: 'f_1',
    assetId: 'as_1',
    pageIndex,
    xMm: 10,
    yMm: 10,
    widthMm: 35,
    heightMm: 45,
    zIndex: 0,
    imageFit: 'fill',
    transform: DEFAULT_IMAGE_TRANSFORM,
    adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
    ...(solidBg
      ? { background: { ...DEFAULT_BACKGROUND_SPEC, mode: 'solid' as const, fillColor: '#dbeafe' } }
      : {}),
  };
}

describe('Step 4 editor export bitmap reuse, direct draw, matte caching, and disposal', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('decodes one bounded export bitmap across 20 placements and 2 pages with 0 work canvases', async () => {
    const created: ReturnType<typeof makeCanvasMock>[] = [];
    vi.stubGlobal('document', {
      createElement: () => {
        const c = makeCanvasMock();
        created.push(c);
        return c;
      },
    });
    vi.stubGlobal('window', { addEventListener: vi.fn() });
    vi.spyOn(nativePrintRunner, 'printImageBatchViaIframe').mockResolvedValue('invoked');
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:page'),
      revokeObjectURL: vi.fn(),
    });
    const bitmapClose = vi.fn();
    const createBitmap = vi
      .fn()
      .mockResolvedValue({ width: 3200, height: 4800, close: bitmapClose });
    vi.stubGlobal('createImageBitmap', createBitmap);

    const file: OperatorOrderFileDto = {
      id: 'f_1',
      assetId: 'as_1',
      originalFilename: 'big.jpg',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 500_000,
      stage: 'originals',
      scanStatus: 'CLEAN',
      failureReason: null,
    };
    const asset: LoadedEditorSourceAsset = {
      file,
      blob: new Blob(['big']),
      objectUrl: 'blob:src',
      naturalWidth: 6000,
      naturalHeight: 9000,
      previewCanvas: { width: 800, height: 1200 } as unknown as HTMLCanvasElement,
      blurScore: 100,
      suggestedAutoEnhance: DEFAULT_IMAGE_ADJUSTMENTS,
    };
    const pool = { get: () => asset } as unknown as EditorImageResourcePool;
    const workerPool = new AdjustmentWorkerPool();
    const items = Array.from({ length: 20 }, (_, i) => makePlacement(`pl_${i}`, i < 12 ? 0 : 1));

    await printComposedSheetViaNativeDialog({
      canvasSpec: { ...DEFAULT_SHEET_CANVAS, pageCount: 2 },
      items,
      pool,
      workerPool,
    });

    expect(createBitmap).toHaveBeenCalledTimes(1);
    expect(createBitmap.mock.calls[0]?.[1]).toMatchObject({ resizeQuality: 'high' });
    expect(bitmapClose).toHaveBeenCalledTimes(1);
    expect(created).toHaveLength(1);
    workerPool.terminateAll();
  });

  it('caches matted source canvas across duplicates and clears buffers on disposeAll', async () => {
    vi.stubGlobal('document', { createElement: () => makeCanvasMock() });
    const revokeSpy = vi.fn();
    vi.stubGlobal('URL', { revokeObjectURL: revokeSpy });

    const workerPool = new AdjustmentWorkerPool();
    const matteSpy = vi.spyOn(workerPool, 'processMatte');
    const pool = new EditorImageResourcePool();
    const previewCanvas = makeCanvasMock();
    previewCanvas.width = 400;
    previewCanvas.height = 500;
    const asset: LoadedEditorSourceAsset = {
      file: {
        id: 'f_1',
        assetId: 'as_1',
        originalFilename: 'p.jpg',
        extension: 'jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 12_000,
        stage: 'originals',
        scanStatus: 'CLEAN',
        failureReason: null,
      },
      blob: new Blob(['x']),
      objectUrl: 'blob:asset-1',
      naturalWidth: 400,
      naturalHeight: 500,
      previewCanvas: previewCanvas as unknown as HTMLCanvasElement,
      blurScore: 100,
      suggestedAutoEnhance: DEFAULT_IMAGE_ADJUSTMENTS,
      segmentationMask: { width: 4, height: 4, data: new Float32Array(16).fill(1) },
    };
    (pool as unknown as { assets: Map<string, LoadedEditorSourceAsset> }).assets.set('as_1', asset);

    const target = makeCanvasMock() as unknown as HTMLCanvasElement;
    await renderSheetPageCanvas({
      targetCanvas: target,
      pageIndex: 0,
      canvasSpec: DEFAULT_SHEET_CANVAS,
      items: [makePlacement('a', 0, true), makePlacement('b', 0, true)],
      pool,
      workerPool,
      dpi: 96,
    });

    expect(matteSpy).toHaveBeenCalledTimes(1);
    expect(asset.mattedCache).toBeDefined();

    const cachedCanvas = asset.mattedCache!.canvas;
    pool.disposeAll();
    workerPool.terminateAll();
    expect(asset.mattedCache).toBeUndefined();
    expect(cachedCanvas.width).toBe(0);
    expect(cachedCanvas.height).toBe(0);
    expect(previewCanvas.width).toBe(0);
    expect(revokeSpy).toHaveBeenCalledWith('blob:asset-1');
  });
});
