import type { OperatorOrderFileDto } from '@printdesk/contracts';
import {
  computeAutoEnhanceAdjustments,
  computeLaplacianBlurScore,
  type NormalizedFaceDetection,
  type SegmentationConfidenceMask,
} from '@printdesk/editor-core';
import { computeWorkingImageDimensions } from '@printdesk/print-engine';
import { fetchShopOrderFileBlob } from '../api/operatorOrders';
import type { AiTaskOptions, AiTaskPhase } from './aiTaskState';

interface MaskJob {
  promise: Promise<SegmentationConfidenceMask>;
  controller: AbortController;
  listeners: Set<(phase: AiTaskPhase) => void>;
  phase: AiTaskPhase;
}

export interface LoadedEditorSourceAsset {
  file: OperatorOrderFileDto;
  blob: Blob;
  objectUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  previewCanvas: HTMLCanvasElement;
  blurScore: number;
  suggestedAutoEnhance: ReturnType<typeof computeAutoEnhanceAdjustments>;
  faceDetections?: NormalizedFaceDetection[] | undefined;
  segmentationMask?: SegmentationConfidenceMask | undefined;
  mattedCache?: { key: string; canvas: HTMLCanvasElement } | undefined;
}

async function decodeImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode customer image.'));
    img.src = objectUrl;
  });
}

function drawPreviewSurface(
  source: CanvasImageSource,
  naturalWidth: number,
  naturalHeight: number,
): HTMLCanvasElement {
  const { width, height } = computeWorkingImageDimensions(naturalWidth, naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);
  }
  return canvas;
}

/**
 * Deduplicated, memory-bounded image asset cache sharing one decoded source across unlimited copies.
 * Disposes object URLs and canvas buffers explicitly on close or order expiry.
 */
export class EditorImageResourcePool {
  private readonly assets = new Map<string, LoadedEditorSourceAsset>();
  private readonly inFlight = new Map<string, Promise<LoadedEditorSourceAsset>>();
  private readonly maskInFlight = new Map<string, MaskJob>();
  private aiDisposer: (() => void) | null = null;

  get(assetId: string): LoadedEditorSourceAsset | undefined {
    return this.assets.get(assetId);
  }

  async ensureAsset(
    shopId: string,
    orderId: string,
    file: OperatorOrderFileDto,
    signal?: AbortSignal,
  ): Promise<LoadedEditorSourceAsset> {
    const cached = this.assets.get(file.assetId);
    if (cached) return cached;
    const pending = this.inFlight.get(file.assetId);
    if (pending) return pending;

    const job = (async () => {
      const { blob } = await fetchShopOrderFileBlob(shopId, orderId, file.id, { signal });
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const objectUrl = URL.createObjectURL(blob);
      try {
        let naturalWidth = 1;
        let naturalHeight = 1;
        let previewCanvas: HTMLCanvasElement;
        if (typeof createImageBitmap === 'function') {
          const bitmap = await createImageBitmap(blob);
          try {
            naturalWidth = bitmap.width;
            naturalHeight = bitmap.height;
            previewCanvas = drawPreviewSurface(bitmap, naturalWidth, naturalHeight);
          } finally {
            bitmap.close();
          }
        } else {
          const img = await decodeImageElement(objectUrl);
          naturalWidth = img.naturalWidth || 1;
          naturalHeight = img.naturalHeight || 1;
          previewCanvas = drawPreviewSurface(img, naturalWidth, naturalHeight);
        }

        const ctx = previewCanvas.getContext('2d', { willReadFrequently: true });
        const imgData = ctx?.getImageData(0, 0, previewCanvas.width, previewCanvas.height);
        const blurScore = imgData
          ? computeLaplacianBlurScore(imgData.data, previewCanvas.width, previewCanvas.height)
          : 100;
        const suggestedAutoEnhance = imgData
          ? computeAutoEnhanceAdjustments(imgData.data)
          : computeAutoEnhanceAdjustments(new Uint8ClampedArray());

        const record: LoadedEditorSourceAsset = {
          file,
          blob,
          objectUrl,
          naturalWidth,
          naturalHeight,
          previewCanvas,
          blurScore,
          suggestedAutoEnhance,
        };
        this.assets.set(file.assetId, record);
        return record;
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        throw err;
      } finally {
        this.inFlight.delete(file.assetId);
      }
    })();

    this.inFlight.set(file.assetId, job);
    return job;
  }

  async detectFacesForAsset(
    assetId: string,
    options: AiTaskOptions = {},
  ): Promise<NormalizedFaceDetection[]> {
    const asset = this.assets.get(assetId);
    if (!asset) throw new Error('Source image not loaded yet.');
    options.signal?.throwIfAborted();
    if (asset.faceDetections) return asset.faceDetections;
    const { getSharedAiRuntime } = await import('./aiRuntimeManager');
    const rt = getSharedAiRuntime();
    this.aiDisposer = () => rt.disposeAll();
    const faces = await rt.detectFaces(asset.previewCanvas, options);
    if (this.assets.get(assetId) === asset) asset.faceDetections = faces;
    return faces;
  }

  async ensureSegmentationMask(
    assetId: string,
    { signal, onPhase }: AiTaskOptions = {},
  ): Promise<SegmentationConfidenceMask> {
    signal?.throwIfAborted();
    const asset = this.assets.get(assetId);
    if (!asset) throw new Error('Source image not loaded yet.');
    if (asset.segmentationMask) return asset.segmentationMask;
    const pending = this.maskInFlight.get(assetId);
    const job = pending && !pending.controller.signal.aborted ? pending : this.startMaskJob(asset);
    return new Promise((resolve, reject) => {
      const listener = (phase: AiTaskPhase) => onPhase?.(phase);
      const stopListening = () => {
        signal?.removeEventListener('abort', onAbort);
        job.listeners.delete(listener);
      };
      const onAbort = () => {
        stopListening();
        if (!job.listeners.size) job.controller.abort();
        reject(signal?.reason);
      };
      job.listeners.add(listener);
      signal?.addEventListener('abort', onAbort, { once: true });
      listener(job.phase);
      void job.promise.then(resolve, reject).finally(stopListening);
    });
  }

  private startMaskJob(asset: LoadedEditorSourceAsset): MaskJob {
    const { assetId } = asset.file;
    const controller = new AbortController();
    const job: MaskJob = {
      controller,
      listeners: new Set(),
      phase: 'loading',
      promise: import('./aiRuntimeManager')
        .then(({ getSharedAiRuntime }) => {
          controller.signal.throwIfAborted();
          const rt = getSharedAiRuntime();
          this.aiDisposer = () => rt.disposeAll();
          return rt.segmentPortrait(asset.previewCanvas, {
            signal: controller.signal,
            onPhase: (phase) => {
              job.phase = phase;
              job.listeners.forEach((notify) => notify(phase));
            },
          });
        })
        .then((mask) => {
          if (this.assets.get(assetId) === asset) asset.segmentationMask = mask;
          return mask;
        })
        .finally(() => {
          if (this.maskInFlight.get(assetId) === job) this.maskInFlight.delete(assetId);
        }),
    };
    this.maskInFlight.set(assetId, job);
    return job;
  }

  disposeAll(): void {
    this.maskInFlight.forEach(({ controller }) => controller.abort());
    this.aiDisposer?.();
    this.aiDisposer = null;
    for (const asset of this.assets.values()) {
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(asset.objectUrl);
      }
      asset.faceDetections = undefined;
      asset.segmentationMask = undefined;
      if (asset.mattedCache) {
        asset.mattedCache.canvas.width = 0;
        asset.mattedCache.canvas.height = 0;
        asset.mattedCache = undefined;
      }
      asset.previewCanvas.width = 0;
      asset.previewCanvas.height = 0;
    }
    this.assets.clear();
    this.inFlight.clear();
    this.maskInFlight.clear();
  }
}
