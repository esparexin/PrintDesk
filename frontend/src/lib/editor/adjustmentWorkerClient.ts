import {
  EDITOR_RESOURCE_LIMITS,
  type BackgroundReplacementSpec,
  type ImageAdjustments,
} from '@printdesk/contracts';
import {
  applyBackgroundMatteToRgba,
  applyPixelAdjustmentsToRgba,
  type SegmentationConfidenceMask,
} from '@printdesk/editor-core';
import type { AdjustmentRequest } from './adjustmentWorker';

interface PendingJob {
  request: AdjustmentRequest;
  complete: (result: ArrayBuffer | Error) => void;
}

export class AdjustmentWorkerPool {
  private workers = new Map<Worker, PendingJob | null>();
  private queue: PendingJob[] = [];

  private drain(): void {
    while (this.queue.length) {
      const idle = [...this.workers].find(([, job]) => job === null)?.[0];
      if (!idle && this.workers.size >= EDITOR_RESOURCE_LIMITS.maxWorkers) return;
      const job = this.queue.shift()!;
      let worker: Worker | undefined = idle;
      try {
        worker ??= new Worker(new URL('./adjustmentWorker.ts', import.meta.url));
        const slot = worker;
        this.workers.set(slot, job);
        slot.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
          if (this.workers.get(slot) !== job) return;
          this.workers.set(slot, null);
          job.complete(data);
          this.drain();
        };
        slot.onerror = () => {
          this.workers.delete(slot);
          slot.terminate();
          job.complete(new Error('Could not apply photo adjustments.'));
          this.drain();
        };
        slot.postMessage(job.request, [job.request.buffer]);
      } catch {
        if (worker) {
          this.workers.delete(worker);
          worker.terminate();
        }
        job.complete(new Error('Could not start photo adjustments.'));
      }
    }
  }

  private enqueue(
    rgba: Uint8ClampedArray,
    makeRequest: (buffer: ArrayBuffer) => AdjustmentRequest,
    fallback: () => Uint8ClampedArray,
    signal?: AbortSignal,
  ): Promise<Uint8ClampedArray> {
    signal?.throwIfAborted();
    if (typeof Worker === 'undefined' || rgba.byteLength < 65_536) {
      return Promise.resolve(fallback());
    }
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        this.queue = this.queue.filter((entry) => entry !== job);
        job.complete(new DOMException('Aborted', 'AbortError'));
      };
      const job: PendingJob = {
        request: makeRequest(new Uint8ClampedArray(rgba).buffer),
        complete: (result) => {
          signal?.removeEventListener('abort', onAbort);
          if (result instanceof Error) reject(result);
          else resolve(new Uint8ClampedArray(result));
        },
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      this.queue.push(job);
      this.drain();
    });
  }

  process(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    adj: ImageAdjustments,
    signal?: AbortSignal,
  ): Promise<Uint8ClampedArray> {
    return this.enqueue(
      rgba,
      (buffer) => ({ kind: 'adjust', buffer, width, height, adj }),
      () => {
        const output = new Uint8ClampedArray(rgba.length);
        applyPixelAdjustmentsToRgba(rgba, output, width, height, adj);
        return output;
      },
      signal,
    );
  }

  processMatte(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    mask: SegmentationConfidenceMask,
    spec: BackgroundReplacementSpec,
    signal?: AbortSignal,
  ): Promise<Uint8ClampedArray> {
    return this.enqueue(
      rgba,
      (buffer) => ({ kind: 'matte', buffer, width, height, mask, spec }),
      () => applyBackgroundMatteToRgba(rgba, width, height, mask, spec),
      signal,
    );
  }

  terminateAll(): void {
    const aborted = new DOMException('Aborted', 'AbortError');
    for (const job of this.queue) job.complete(aborted);
    for (const [worker, job] of this.workers) {
      worker.terminate();
      job?.complete(aborted);
    }
    this.queue = [];
    this.workers.clear();
  }
}
