import { EDITOR_RESOURCE_LIMITS, type ImageAdjustments } from '@printdesk/contracts';
import { applyPixelAdjustmentsToRgba } from '@printdesk/editor-core';

const WORKER_SCRIPT = `
self.onmessage = (ev) => {
  const { id, buffer, width, height, adj } = ev.data;
  const src = new Uint8ClampedArray(buffer);
  const dst = new Uint8ClampedArray(src.length);
  const expMult = Math.pow(2, adj.exposure / 60);
  const brightOffset = (adj.brightness / 100) * 64;
  const cFactor = Math.pow((100 + adj.contrast) / 100, 1.3);
  const satFactor = (100 + adj.saturation) / 100;
  const tempShift = (adj.temperature / 100) * 28;
  const tintShift = (adj.tint / 100) * 22;
  const clampByte = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  for (let i = 0; i + 3 < src.length; i += 4) {
    let r = src[i] * expMult + brightOffset + tempShift;
    let g = src[i + 1] * expMult + brightOffset - tintShift;
    let b = src[i + 2] * expMult + brightOffset - tempShift;
    r = (r - 128) * cFactor + 128;
    g = (g - 128) * cFactor + 128;
    b = (b - 128) * cFactor + 128;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    if (adj.shadows !== 0 && lum < 0.5) {
      const lift = (adj.shadows / 100) * 45 * (1 - lum * 2);
      r += lift; g += lift; b += lift;
    }
    if (adj.highlights !== 0 && lum > 0.5) {
      const pull = (adj.highlights / 100) * 45 * ((lum - 0.5) * 2);
      r += pull; g += pull; b += pull;
    }
    const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    dst[i] = clampByte(gray + (r - gray) * satFactor);
    dst[i + 1] = clampByte(gray + (g - gray) * satFactor);
    dst[i + 2] = clampByte(gray + (b - gray) * satFactor);
    dst[i + 3] = src[i + 3];
  }
  self.postMessage({ id, buffer: dst.buffer }, [dst.buffer]);
};`;

interface PendingJob {
  resolve: (data: Uint8ClampedArray) => void;
  reject: (err: Error) => void;
}

/**
 * Bounded Web Worker pool (<= 2 workers) executing tone adjustments off the UI thread with sync fallback.
 */
export class AdjustmentWorkerPool {
  private workers: Worker[] = [];
  private workerUrl: string | null = null;
  private busy = 0;
  private seq = 0;
  private pending = new Map<number, PendingJob>();
  private queue: Array<() => void> = [];

  private ensureWorker(index: number): Worker | null {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined') return null;
    if (!this.workerUrl) {
      this.workerUrl = URL.createObjectURL(
        new Blob([WORKER_SCRIPT], { type: 'application/javascript' }),
      );
    }
    if (!this.workers[index]) {
      const w = new Worker(this.workerUrl);
      w.onmessage = (ev: MessageEvent<{ id: number; buffer: ArrayBuffer }>) => {
        const job = this.pending.get(ev.data.id);
        this.pending.delete(ev.data.id);
        this.busy = Math.max(0, this.busy - 1);
        job?.resolve(new Uint8ClampedArray(ev.data.buffer));
        this.queue.shift()?.();
      };
      this.workers[index] = w;
    }
    return this.workers[index] ?? null;
  }

  async process(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    adj: ImageAdjustments,
    signal?: AbortSignal,
  ): Promise<Uint8ClampedArray> {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (
      typeof Worker === 'undefined' ||
      adj.sharpening > 0 ||
      adj.noiseReduction > 0 ||
      rgba.byteLength < 65_536
    ) {
      const out = new Uint8ClampedArray(rgba.length);
      applyPixelAdjustmentsToRgba(rgba, out, width, height, adj);
      return out;
    }

    if (this.busy >= EDITOR_RESOURCE_LIMITS.maxWorkers) {
      await new Promise<void>((res) => this.queue.push(res));
    }
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    const workerIdx = this.busy % EDITOR_RESOURCE_LIMITS.maxWorkers;
    const worker = this.ensureWorker(workerIdx);
    if (!worker) {
      const out = new Uint8ClampedArray(rgba.length);
      applyPixelAdjustmentsToRgba(rgba, out, width, height, adj);
      return out;
    }

    this.busy += 1;
    const jobId = ++this.seq;
    const copy = new Uint8ClampedArray(rgba);
    return new Promise<Uint8ClampedArray>((resolve, reject) => {
      const onAbort = () => {
        if (this.pending.delete(jobId)) {
          this.busy = Math.max(0, this.busy - 1);
          this.queue.shift()?.();
        }
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      this.pending.set(jobId, {
        resolve: (out) => {
          signal?.removeEventListener('abort', onAbort);
          resolve(out);
        },
        reject,
      });
      worker.postMessage({ id: jobId, buffer: copy.buffer, width, height, adj }, [copy.buffer]);
    });
  }

  terminateAll(): void {
    for (const w of this.workers) w.terminate();
    this.workers = [];
    if (this.workerUrl && typeof URL !== 'undefined') URL.revokeObjectURL(this.workerUrl);
    this.workerUrl = null;
    this.pending.clear();
    this.queue = [];
    this.busy = 0;
  }
}
