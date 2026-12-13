import type { NormalizedFaceDetection, SegmentationConfidenceMask } from '@printdesk/editor-core';
import type { AiWorkerResponse } from './aiVisionWorker';

const MAX_AI_EDGE_PX = 512;
const AI_TASK_TIMEOUT_MS = 25_000;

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
    const pendingReject = this.abortPending;
    this.abortPending = null;
    if (this.worker) {
      try {
        this.worker.postMessage({ id: 0, kind: 'dispose' });
      } catch {
        // Ignore postMessage failure on closing worker
      }
      this.worker.terminate();
      this.worker = null;
    }
    pendingReject?.(new DOMException('Aborted', 'AbortError'));
  }

  private async runInWorker(
    kind: 'detect_face' | 'segment_portrait',
    scaledCanvas: HTMLCanvasElement,
    signal?: AbortSignal,
  ): Promise<AiWorkerResponse> {
    if (typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') {
      throw new Error('Local AI processing requires Web Worker support.');
    }
    const bitmap = await createImageBitmap(scaledCanvas);
    if (signal?.aborted) {
      bitmap.close();
      throw new DOMException('Aborted', 'AbortError');
    }
    if (!this.worker) {
      this.worker = new Worker(new URL('./aiVisionWorker.ts', import.meta.url));
    }
    const worker = this.worker;
    const id = ++this.reqSeq;

    return new Promise<AiWorkerResponse>((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        globalThis.clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        this.abortPending = null;
      };
      const settleReject = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };
      const timer = globalThis.setTimeout(() => {
        this.abortPending = null;
        this.terminateWorker();
        settleReject(new Error('Local AI analysis timed out.'));
      }, AI_TASK_TIMEOUT_MS);

      const onAbort = () => {
        this.abortPending = null;
        this.terminateWorker();
        settleReject(new DOMException('Aborted', 'AbortError'));
      };
      const onMessage = (ev: MessageEvent<AiWorkerResponse>) => {
        if (ev.data.id !== id || settled) return;
        settled = true;
        cleanup();
        resolve(ev.data);
      };
      const onError = (err: ErrorEvent) => {
        this.abortPending = null;
        this.terminateWorker();
        settleReject(new Error(err.message || 'WORKER_RUNTIME_ERROR'));
      };

      this.abortPending = (err) => settleReject(err);
      signal?.addEventListener('abort', onAbort, { once: true });
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      try {
        worker.postMessage({ id, kind, bitmap }, [bitmap]);
      } catch (err) {
        bitmap.close();
        settleReject(err instanceof Error ? err : new Error('Failed to send image to AI worker.'));
      }
    });
  }

  private async runTask<T>(
    sourceCanvas: HTMLCanvasElement,
    kind: 'detect_face' | 'segment_portrait',
    fromWorker: (res: Extract<AiWorkerResponse, { ok: true }>) => T | null,
    signal?: AbortSignal,
  ): Promise<T> {
    return this.runSerialized(async () => {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const scaled = drawBoundedAiCanvas(sourceCanvas);
      try {
        const res = await this.runInWorker(kind, scaled, signal);
        if (!res.ok) throw new Error(res.message);
        const out = fromWorker(res);
        if (out === null) throw new Error('Invalid local AI worker response.');
        return out;
      } finally {
        scaled.width = 0;
        scaled.height = 0;
      }
    });
  }

  detectFaces(
    sourceCanvas: HTMLCanvasElement,
    signal?: AbortSignal,
  ): Promise<NormalizedFaceDetection[]> {
    return this.runTask(
      sourceCanvas,
      'detect_face',
      (res) => (res.kind === 'detect_face' ? res.faces : null),
      signal,
    );
  }

  segmentPortrait(
    sourceCanvas: HTMLCanvasElement,
    signal?: AbortSignal,
  ): Promise<SegmentationConfidenceMask> {
    return this.runTask(
      sourceCanvas,
      'segment_portrait',
      (res) =>
        res.kind === 'segment_portrait'
          ? { width: res.width, height: res.height, data: new Float32Array(res.maskBuffer) }
          : null,
      signal,
    );
  }

  disposeAll(): void {
    this.terminateWorker();
  }
}

const runtime = new SharedAiRuntimeManager();

export function getSharedAiRuntime(): SharedAiRuntimeManager {
  return runtime;
}
