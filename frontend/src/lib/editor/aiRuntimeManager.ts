import type { NormalizedFaceDetection, SegmentationConfidenceMask } from '@printdesk/editor-core';
import { createMediaPipeSession, type LoadedMediaPipeSession } from './mediapipeTasks';
import type { AiWorkerResponse } from './aiVisionWorker';

const MAX_AI_EDGE_PX = 512;
const AI_TASK_TIMEOUT_MS = 25_000;

function drawBoundedAiCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const maxDim = Math.max(source.width, source.height, 1);
  const scale = maxDim > MAX_AI_EDGE_PX ? MAX_AI_EDGE_PX / maxDim : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, Math.round(source.width * scale));
  canvas.height = Math.max(16, Math.round(source.height * scale));
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Shared singleton controller for strictly lazy, bounded, cancellable local AI tasks.
 * Reuses one worker/session across actions and frees WASM/TFLite memory on close or expiry.
 */
class SharedAiRuntimeManager {
  private worker: Worker | null = null;
  private directSession: LoadedMediaPipeSession | null = null;
  private reqSeq = 0;
  private queue: Promise<void> = Promise.resolve();

  private runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    const task = this.queue.then(fn, fn);
    this.queue = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }

  private terminateWorker(): void {
    if (this.worker) {
      try {
        this.worker.postMessage({ id: 0, kind: 'dispose' });
      } catch {
        // Ignore postMessage failure on closing worker
      }
      this.worker.terminate();
      this.worker = null;
    }
  }

  private async runInWorker(
    kind: 'detect_face' | 'segment_portrait',
    scaledCanvas: HTMLCanvasElement,
    signal?: AbortSignal,
  ): Promise<AiWorkerResponse> {
    if (typeof Worker === 'undefined' || typeof createImageBitmap !== 'function') {
      throw new Error('WORKER_UNAVAILABLE');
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
      const timer = globalThis.setTimeout(() => {
        cleanup();
        this.terminateWorker();
        reject(new Error('Local AI analysis timed out.'));
      }, AI_TASK_TIMEOUT_MS);

      const onAbort = () => {
        cleanup();
        this.terminateWorker();
        reject(new DOMException('Aborted', 'AbortError'));
      };
      const onMessage = (ev: MessageEvent<AiWorkerResponse>) => {
        if (ev.data.id !== id) return;
        cleanup();
        resolve(ev.data);
      };
      const onError = (err: ErrorEvent) => {
        cleanup();
        this.terminateWorker();
        reject(new Error(err.message || 'WORKER_RUNTIME_ERROR'));
      };
      const cleanup = () => {
        globalThis.clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
      };

      signal?.addEventListener('abort', onAbort, { once: true });
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      worker.postMessage({ id, kind, bitmap }, [bitmap]);
    });
  }

  private async runTask<T>(
    sourceCanvas: HTMLCanvasElement,
    kind: 'detect_face' | 'segment_portrait',
    fromWorker: (res: Extract<AiWorkerResponse, { ok: true }>) => T | null,
    directFallback: (session: LoadedMediaPipeSession, scaled: HTMLCanvasElement) => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    return this.runSerialized(async () => {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const scaled = drawBoundedAiCanvas(sourceCanvas);
      try {
        try {
          const res = await this.runInWorker(kind, scaled, signal);
          if (!res.ok) throw new Error(res.message);
          const out = fromWorker(res);
          if (out !== null) return out;
        } catch (err) {
          if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError'))
            throw err;
        }
        if (!this.directSession) this.directSession = await createMediaPipeSession();
        return await directFallback(this.directSession, scaled);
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
      (s, c) => s.detectFaces(c, c.width, c.height),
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
      (s, c) => s.segmentPortrait(c),
      signal,
    );
  }

  disposeAll(): void {
    this.terminateWorker();
    this.directSession?.close();
    this.directSession = null;
  }
}

const runtime = new SharedAiRuntimeManager();

export function getSharedAiRuntime(): SharedAiRuntimeManager {
  return runtime;
}
