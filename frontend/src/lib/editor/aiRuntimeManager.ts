import type { NormalizedFaceDetection, SegmentationConfidenceMask } from '@printdesk/editor-core';
import type { AiWorkerEvent, AiWorkerResponse } from './aiVisionWorker';
import { AiTaskError, type AiTaskKind, type AiTaskOptions, type AiTaskPhase } from './aiTaskState';

const MAX_AI_EDGE_PX = 512;
const AI_PHASE_TIMEOUT_MS: Record<AiTaskPhase, number> = {
  loading: 90_000,
  processing: 25_000,
};

function drawBoundedAiCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  if (
    !source ||
    !Number.isFinite(source.width) ||
    source.width <= 0 ||
    !Number.isFinite(source.height) ||
    source.height <= 0
  ) {
    throw new Error('Valid source canvas is required for local AI analysis.');
  }
  const maxDim = Math.max(source.width, source.height);
  const scale = maxDim > MAX_AI_EDGE_PX ? MAX_AI_EDGE_PX / maxDim : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, Math.round(source.width * scale));
  canvas.height = Math.max(16, Math.round(source.height * scale));
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Shared singleton controller for strictly lazy, worker-only, bounded, cancellable local AI tasks.
 * Never falls back to main-thread inference on worker error, timeout, or cancellation.
 */
class SharedAiRuntimeManager {
  private worker: Worker | null = null;
  private reqSeq = 0;
  private queue: Promise<void> = Promise.resolve();
  private abortPending: ((reason: Error) => void) | null = null;

  private runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    const task = this.queue.then(fn, fn);
    this.queue = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }

  private terminateWorker(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private async runInWorker(
    kind: AiTaskKind,
    scaledCanvas: HTMLCanvasElement,
    { signal, onPhase }: AiTaskOptions,
  ): Promise<AiWorkerResponse> {
    if (typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') {
      throw new AiTaskError('unsupported');
    }
    const bitmap = await createImageBitmap(scaledCanvas);
    const id = ++this.reqSeq;
    try {
      signal?.throwIfAborted();
      this.worker ??= new Worker(new URL('./aiVisionWorker.ts', import.meta.url));
    } catch (err) {
      bitmap.close();
      if (signal?.aborted) throw err;
      throw new AiTaskError('worker-failed');
    }
    const worker = this.worker;

    return new Promise<AiWorkerResponse>((resolve, reject) => {
      let phase: AiTaskPhase = 'loading';
      let timer: ReturnType<typeof setTimeout>;
      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        this.abortPending = null;
      };
      const fail = (err: Error) => {
        cleanup();
        this.terminateWorker();
        reject(err);
      };
      const beginPhase = (next: AiTaskPhase) => {
        clearTimeout(timer);
        phase = next;
        onPhase?.(phase);
        timer = setTimeout(
          () => fail(new AiTaskError(phase === 'loading' ? 'load-timeout' : 'processing-timeout')),
          AI_PHASE_TIMEOUT_MS[phase],
        );
      };
      const onAbort = () => fail(new DOMException('Aborted', 'AbortError'));
      const onError = () => fail(new AiTaskError('worker-failed'));
      const onMessage = ({ data }: MessageEvent<AiWorkerEvent>) => {
        if (data.id !== id) return;
        if ('phase' in data) {
          beginPhase(data.phase);
        } else if (!data.ok) {
          fail(new AiTaskError(phase === 'loading' ? 'load-failed' : 'processing-failed'));
        } else {
          cleanup();
          resolve(data);
        }
      };

      this.abortPending = fail;
      signal?.addEventListener('abort', onAbort, { once: true });
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      beginPhase('loading');
      try {
        worker.postMessage({ id, kind, bitmap }, [bitmap]);
      } catch {
        bitmap.close();
        onError();
      }
    });
  }

  private async runTask<T>(
    sourceCanvas: HTMLCanvasElement,
    kind: AiTaskKind,
    fromWorker: (res: Extract<AiWorkerResponse, { ok: true }>) => T | null,
    options: AiTaskOptions,
  ): Promise<T> {
    return this.runSerialized(async () => {
      options.signal?.throwIfAborted();
      const scaled = drawBoundedAiCanvas(sourceCanvas);
      try {
        const res = await this.runInWorker(kind, scaled, options);
        const out = res.ok ? fromWorker(res) : null;
        if (out === null) throw new AiTaskError('processing-failed');
        return out;
      } finally {
        scaled.width = 0;
        scaled.height = 0;
      }
    });
  }

  detectFaces(
    sourceCanvas: HTMLCanvasElement,
    options: AiTaskOptions = {},
  ): Promise<NormalizedFaceDetection[]> {
    return this.runTask(
      sourceCanvas,
      'detect_face',
      (res) => (res.kind === 'detect_face' ? res.faces : null),
      options,
    );
  }

  segmentPortrait(
    sourceCanvas: HTMLCanvasElement,
    options: AiTaskOptions = {},
  ): Promise<SegmentationConfidenceMask> {
    return this.runTask(
      sourceCanvas,
      'segment_portrait',
      (res) =>
        res.kind === 'segment_portrait'
          ? { width: res.width, height: res.height, data: new Float32Array(res.maskBuffer) }
          : null,
      options,
    );
  }

  disposeAll(): void {
    if (this.abortPending) this.abortPending(new DOMException('Aborted', 'AbortError'));
    else this.terminateWorker();
  }
}

const runtime = new SharedAiRuntimeManager();

export function getSharedAiRuntime(): SharedAiRuntimeManager {
  return runtime;
}
