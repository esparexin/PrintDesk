import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getSharedAiRuntime } from '../lib/editor/aiRuntimeManager';
import type { AiWorkerEvent } from '../lib/editor/aiVisionWorker';

class TestWorker extends EventTarget {
  static latest: TestWorker;
  id = 0;
  terminate = vi.fn();

  constructor() {
    super();
    TestWorker.latest = this;
  }

  postMessage({ id }: { id: number }) {
    this.id = id;
  }

  emit(event: Omit<Extract<AiWorkerEvent, { phase: 'processing' }>, 'id'>) {
    this.dispatchEvent(new MessageEvent('message', { data: { id: this.id, ...event } }));
  }

  finish() {
    this.dispatchEvent(
      new MessageEvent('message', {
        data: { id: this.id, kind: 'detect_face', ok: true, faces: [] },
      }),
    );
  }
}

const canvas = { width: 64, height: 64 } as HTMLCanvasElement;
const runtime = getSharedAiRuntime();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('Worker', TestWorker);
  vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ close: vi.fn() }));
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage: vi.fn() }) }),
  });
});

afterEach(() => {
  runtime.disposeAll();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('local AI worker lifecycle', () => {
  it('reports missing worker support without inference fallback', async () => {
    vi.stubGlobal('Worker', undefined);
    await expect(runtime.detectFaces(canvas)).rejects.toMatchObject({ failure: 'unsupported' });
  });

  it('terminates crashed workers and aborts a subsequent request', async () => {
    const task = runtime.detectFaces(canvas);
    const result = expect(task).rejects.toMatchObject({ failure: 'worker-failed' });
    await vi.advanceTimersByTimeAsync(0);
    const failed = TestWorker.latest;
    failed.dispatchEvent(new Event('error'));
    await result;
    expect(failed.terminate).toHaveBeenCalledOnce();

    const controller = new AbortController();
    const retry = runtime.segmentPortrait(canvas, { signal: controller.signal });
    const cancelled = expect(retry).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(0);
    expect(TestWorker.latest).not.toBe(failed);
    controller.abort();
    await cancelled;
    expect(TestWorker.latest.terminate).toHaveBeenCalledOnce();
  });

  it('supports slow initialization and starts a fresh inference deadline when the model is ready', async () => {
    const onPhase = vi.fn();
    const task = runtime.detectFaces(canvas, { onPhase });
    await vi.advanceTimersByTimeAsync(70_000);
    const worker = TestWorker.latest;
    expect(onPhase.mock.calls).toEqual([['loading']]);
    worker.emit({ phase: 'processing' });
    await vi.advanceTimersByTimeAsync(24_999);
    expect(worker.terminate).not.toHaveBeenCalled();
    worker.finish();
    await expect(task).resolves.toEqual([]);
    expect(onPhase.mock.calls).toEqual([['loading'], ['processing']]);
  });

  it('reports runtime timeout and allows a fresh worker to retry', async () => {
    const task = runtime.detectFaces(canvas);
    const result = expect(task).rejects.toMatchObject({ failure: 'load-timeout' });
    await vi.advanceTimersByTimeAsync(90_000);
    await result;
    const failed = TestWorker.latest;
    expect(failed.terminate).toHaveBeenCalledOnce();
    const retry = runtime.detectFaces(canvas);
    await vi.advanceTimersByTimeAsync(0);
    expect(TestWorker.latest).not.toBe(failed);
    TestWorker.latest.finish();
    await expect(retry).resolves.toEqual([]);
  });

  it('reports processing timeout after the ready event', async () => {
    const task = runtime.detectFaces(canvas);
    const result = expect(task).rejects.toMatchObject({ failure: 'processing-timeout' });
    await vi.advanceTimersByTimeAsync(0);
    TestWorker.latest.emit({ phase: 'processing' });
    await vi.advanceTimersByTimeAsync(25_000);
    await result;
    expect(TestWorker.latest.terminate).toHaveBeenCalledOnce();
  });
});
