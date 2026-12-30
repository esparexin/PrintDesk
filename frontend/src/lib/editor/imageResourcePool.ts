import type { OperatorOrderFileDto } from '@printdesk/contracts';
import type {
  computeAutoEnhanceAdjustments,
  NormalizedFaceDetection,
  SegmentationConfidenceMask,
} from '@printdesk/editor-core';
import { fetchShopOrderFileBlob } from '../api/operatorOrders';
import type { AiTaskOptions, AiTaskPhase } from './aiTaskState';
import { buildLoadedEditorAsset, createThumbnailObjectUrl } from './editorImageDecode';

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

/**
 * Deduplicated, memory-bounded image asset cache sharing one decoded source across unlimited copies.
 * Disposes object URLs and canvas buffers explicitly on close or order expiry.
 */
export class EditorImageResourcePool {
  private readonly assets = new Map<string, LoadedEditorSourceAsset>();
  private readonly inFlight = new Map<string, Promise<LoadedEditorSourceAsset>>();
  private readonly thumbnails = new Map<string, string>();
  private readonly thumbInFlight = new Map<string, Promise<string | null>>();
  private readonly maskInFlight = new Map<string, MaskJob>();
  private aiDisposer: (() => void) | null = null;

  get(assetId: string): LoadedEditorSourceAsset | undefined {
    return this.assets.get(assetId);
  }

  getThumbnailUrl(assetId: string): string | undefined {
    return this.assets.get(assetId)?.objectUrl ?? this.thumbnails.get(assetId);
  }

  async ensureThumbnail(
    shopId: string,
    orderId: string,
    file: OperatorOrderFileDto,
    signal?: AbortSignal,
  ): Promise<string | null> {
    const existing = this.getThumbnailUrl(file.assetId);
    if (existing) return existing;
    const pending = this.thumbInFlight.get(file.assetId);
    if (pending) return pending;

    const job = (async () => {
      try {
        const { blob } = await fetchShopOrderFileBlob(shopId, orderId, file.id, { signal });
        if (signal?.aborted) return null;
        const thumbUrl = await createThumbnailObjectUrl(blob);
        if (!thumbUrl) return null;
        if (signal?.aborted) {
          URL.revokeObjectURL(thumbUrl);
          return null;
        }
        this.thumbnails.set(file.assetId, thumbUrl);
        return thumbUrl;
      } catch {
        return null;
      } finally {
        this.thumbInFlight.delete(file.assetId);
      }
    })();

    this.thumbInFlight.set(file.assetId, job);
    return job;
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
      const record = await buildLoadedEditorAsset(file, blob);
      if (signal?.aborted) {
        URL.revokeObjectURL(record.objectUrl);
        record.previewCanvas.width = 0;
        record.previewCanvas.height = 0;
        throw new DOMException('Aborted', 'AbortError');
      }
      this.assets.set(file.assetId, record);
      return record;
    })().finally(() => {
      this.inFlight.delete(file.assetId);
    });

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
    for (const thumbUrl of this.thumbnails.values()) {
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(thumbUrl);
      }
    }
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
    this.thumbnails.clear();
    this.thumbInFlight.clear();
    this.assets.clear();
    this.inFlight.clear();
    this.maskInFlight.clear();
  }
}
