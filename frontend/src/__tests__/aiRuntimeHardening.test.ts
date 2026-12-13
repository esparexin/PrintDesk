import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_BACKGROUND_SPEC,
  DEFAULT_IMAGE_ADJUSTMENTS,
  DEFAULT_IMAGE_TRANSFORM,
  type LayoutPlacement,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import { AdjustmentWorkerPool } from '../lib/editor/adjustmentWorkerClient';
import { getSharedAiRuntime } from '../lib/editor/aiRuntimeManager';
import { renderSheetPageCanvas } from '../lib/editor/canvasRenderer';
import {
  DEFAULT_SHEET_CANVAS,
  resolvePassportAlignedPlacement,
} from '../lib/editor/editorDocHelpers';
import type {
  EditorImageResourcePool,
  LoadedEditorSourceAsset,
} from '../lib/editor/imageResourcePool';
import {
  installWorkerSameOriginGuard,
  isAllowedSameOriginAssetUrl,
} from '../lib/editor/workerFetchGuard';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('PR 10.1 AI worker isolation, no main-thread fallback, and passport export accuracy', () => {
  it('enforces exact URL.origin equality and skips global window.fetch override', async () => {
    const origin = 'https://printdesk.palnadu.dev';
    expect(
      isAllowedSameOriginAssetUrl('/vendor/mediapipe/wasm/vision_wasm_internal.wasm', origin),
    ).toBe(true);
    expect(
      isAllowedSameOriginAssetUrl(
        `${origin}/vendor/mediapipe/models/blaze_face_short_range.tflite`,
        origin,
      ),
    ).toBe(true);
    expect(isAllowedSameOriginAssetUrl(`blob:${origin}/unit-test-uuid`, origin)).toBe(true);
    expect(isAllowedSameOriginAssetUrl(`${origin}.evil.example/telemetry`, origin)).toBe(false);
    expect(isAllowedSameOriginAssetUrl('//evil.example/collect', origin)).toBe(false);
    expect(isAllowedSameOriginAssetUrl('https://cdn.jsdelivr.net/npm/wasm', origin)).toBe(false);
    expect(isAllowedSameOriginAssetUrl('blob:https://evil.example/uuid', origin)).toBe(false);
    expect(isAllowedSameOriginAssetUrl('', origin)).toBe(false);

    const windowFetch = vi.fn();
    vi.stubGlobal('self', { fetch: windowFetch, location: { origin }, document: {} });
    installWorkerSameOriginGuard();
    expect((globalThis.self as unknown as { fetch: typeof fetch }).fetch).toBe(windowFetch);

    const baseFetch = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubGlobal('self', { fetch: baseFetch, location: { origin } });

    installWorkerSameOriginGuard();

    const guardedFetch = (globalThis.self as unknown as { fetch: typeof fetch }).fetch;
    const blockedPrefix = await guardedFetch(`${origin}.evil.example/beacon`);
    expect(blockedPrefix.status).toBe(403);
    expect(baseFetch).not.toHaveBeenCalled();

    const allowedLocal = await guardedFetch('/vendor/mediapipe/wasm/vision_wasm_internal.wasm');
    expect(allowedLocal.status).toBe(200);
    expect(baseFetch).toHaveBeenCalledTimes(1);
  });

  it('rejects worker unavailability and cancellation without falling back to main-thread AI', async () => {
    const rt = getSharedAiRuntime();
    const fakeCanvas = {
      width: 64,
      height: 64,
      getContext: () => ({ drawImage: vi.fn() }),
    } as unknown as HTMLCanvasElement;

    vi.stubGlobal('document', {
      createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage: vi.fn() }) }),
    });
    vi.stubGlobal('Worker', undefined);
    await expect(rt.detectFaces(fakeCanvas)).rejects.toThrow(/Web Worker/);

    const terminate = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 64, height: 64, close: vi.fn() }),
    );
    vi.stubGlobal(
      'Worker',
      class {
        private errHandlers: Array<(e: unknown) => void> = [];
        addEventListener(type: string, fn: (e: unknown) => void) {
          if (type === 'error') this.errHandlers.push(fn);
        }
        removeEventListener = vi.fn();
        postMessage() {
          queueMicrotask(() => this.errHandlers.forEach((fn) => fn({ message: 'worker_crashed' })));
        }
        terminate = terminate;
      },
    );
    await expect(rt.detectFaces(fakeCanvas)).rejects.toThrow(/worker_crashed/);
    expect(terminate).toHaveBeenCalledTimes(1);

    const ctrl = new AbortController();
    ctrl.abort();
    await expect(rt.segmentPortrait(fakeCanvas, ctrl.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    rt.disposeAll();
  });

  it('resets prior pan on passport align and renders rotated high-res export without blank edges', async () => {
    const baseItem: LayoutPlacement = {
      id: 'itm_p1',
      fileId: 'f_1',
      assetId: 'as_1',
      pageIndex: 0,
      xMm: 10,
      yMm: 10,
      widthMm: 35,
      heightMm: 45,
      zIndex: 0,
      transform: { ...DEFAULT_IMAGE_TRANSFORM, panX: 0.45, panY: -0.35 },
      adjustments: DEFAULT_IMAGE_ADJUSTMENTS,
      background: { ...DEFAULT_BACKGROUND_SPEC, mode: 'solid', fillColor: '#dbeafe' },
    };

    const aligned = resolvePassportAlignedPlacement({
      faces: [
        {
          x: 0.3,
          y: 0.2,
          width: 0.3,
          height: 0.35,
          score: 0.9,
          leftEye: { x: 0.52, y: 0.36 },
          rightEye: { x: 0.4, y: 0.33 },
        },
      ],
      imageWidth: 1000,
      imageHeight: 1200,
      active: baseItem,
      canvasSpec: DEFAULT_SHEET_CANVAS,
    });
    const nextItem = aligned!.apply(baseItem);
    expect(nextItem).toMatchObject({
      imageFit: 'fill',
      transform: { panX: 0, panY: 0, zoom: baseItem.transform.zoom },
    });

    const makeCtx = () => ({
      fillStyle: '',
      fillRect: vi.fn(),
      save: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
      restore: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(64) })),
      putImageData: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
    });
    const createdCanvases: Array<{
      width: number;
      height: number;
      ctx: ReturnType<typeof makeCtx>;
    }> = [];
    vi.stubGlobal('document', {
      createElement: () => {
        const ctx = makeCtx();
        const c = { width: 0, height: 0, getContext: () => ctx, ctx };
        createdCanvases.push(c);
        return c;
      },
    });
    const hiClose = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 1200, height: 1500, close: hiClose }),
    );

    const file: OperatorOrderFileDto = {
      id: 'f_1',
      assetId: 'as_1',
      originalFilename: 'portrait.jpg',
      extension: 'jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 10_000,
      stage: 'originals',
      scanStatus: 'CLEAN',
      failureReason: null,
    };
    const fakeAsset: LoadedEditorSourceAsset = {
      file,
      blob: new Blob(['x']),
      objectUrl: 'blob:test',
      naturalWidth: 1200,
      naturalHeight: 1500,
      previewCanvas: { width: 800, height: 1000 } as unknown as HTMLCanvasElement,
      blurScore: 100,
      suggestedAutoEnhance: DEFAULT_IMAGE_ADJUSTMENTS,
    };
    const pool = {
      get: () => fakeAsset,
      ensureSegmentationMask: vi.fn().mockResolvedValue({
        width: 4,
        height: 4,
        data: new Float32Array(16).fill(1),
      }),
    } as unknown as EditorImageResourcePool;

    const targetCanvas = {
      width: 0,
      height: 0,
      getContext: makeCtx,
    } as unknown as HTMLCanvasElement;
    const workerPool = new AdjustmentWorkerPool();

    await renderSheetPageCanvas({
      targetCanvas,
      pageIndex: 0,
      canvasSpec: DEFAULT_SHEET_CANVAS,
      items: [nextItem],
      pool,
      workerPool,
      dpi: 300,
      highResExport: true,
    });

    expect(hiClose).toHaveBeenCalledTimes(1);
    const workCanvas = createdCanvases.find(
      (c) => (c.ctx.scale as ReturnType<typeof vi.fn>).mock.calls.length > 0,
    )!;
    const [drawWidth, drawHeight] = workCanvas.ctx.drawImage.mock.calls[0]!.slice(-2);
    const theta = Math.abs((nextItem.transform.rotationDeg * Math.PI) / 180);
    const widthMargin =
      drawWidth - nextItem.widthMm * Math.cos(theta) - nextItem.heightMm * Math.sin(theta);
    const heightMargin =
      drawHeight - nextItem.widthMm * Math.sin(theta) - nextItem.heightMm * Math.cos(theta);
    expect(Math.min(widthMargin, heightMargin)).toBeGreaterThanOrEqual(-1e-8);
    expect(workCanvas.ctx.fillRect).toHaveBeenCalled();
    expect(workCanvas).toMatchObject({ width: 0, height: 0, ctx: { fillStyle: '#dbeafe' } });
    workerPool.terminateAll();
  });
});
