import type { AiTaskKind } from './aiTaskState';
import type { NormalizedFaceDetection } from '@printdesk/editor-core';
import { installWorkerSameOriginGuard } from './workerFetchGuard';
import { createMediaPipeSession, type LoadedMediaPipeSession } from './mediapipeTasks';

installWorkerSameOriginGuard();

type AiWorkerRequest = { id: number; kind: AiTaskKind; bitmap: ImageBitmap };

export type AiWorkerResponse =
  | { id: number; ok: true; kind: 'detect_face'; faces: NormalizedFaceDetection[] }
  | {
      id: number;
      ok: true;
      kind: 'segment_portrait';
      width: number;
      height: number;
      maskBuffer: ArrayBuffer;
    }
  | { id: number; ok: false };

export type AiWorkerEvent = AiWorkerResponse | { id: number; phase: 'processing' };

let sessionPromise: Promise<LoadedMediaPipeSession> | null = null;

async function getSession() {
  if (!sessionPromise) sessionPromise = createMediaPipeSession();
  return sessionPromise;
}

self.addEventListener('message', async (ev: MessageEvent<AiWorkerRequest>) => {
  const msg = ev.data;
  if (!msg || typeof msg !== 'object') return;

  try {
    if (
      !msg.bitmap ||
      !Number.isFinite(msg.bitmap.width) ||
      msg.bitmap.width <= 0 ||
      !Number.isFinite(msg.bitmap.height) ||
      msg.bitmap.height <= 0
    ) {
      throw new Error('Invalid image frame for local AI processing.');
    }
    const session = await getSession();
    await session.prepare(msg.kind);
    self.postMessage({ id: msg.id, phase: 'processing' } satisfies AiWorkerEvent);
    if (msg.kind === 'detect_face') {
      const faces = await session.detectFaces(msg.bitmap, msg.bitmap.width, msg.bitmap.height);
      const reply: AiWorkerResponse = { id: msg.id, ok: true, kind: 'detect_face', faces };
      self.postMessage(reply);
    } else if (msg.kind === 'segment_portrait') {
      const mask = await session.segmentPortrait(msg.bitmap);
      const buf = mask.data.buffer as ArrayBuffer;
      const reply: AiWorkerResponse = {
        id: msg.id,
        ok: true,
        kind: 'segment_portrait',
        width: mask.width,
        height: mask.height,
        maskBuffer: buf,
      };
      self.postMessage(reply, { transfer: [buf] });
    } else {
      throw new Error('Unsupported AI task kind.');
    }
  } catch {
    self.postMessage({ id: msg.id, ok: false } satisfies AiWorkerResponse);
  } finally {
    msg.bitmap?.close();
  }
});
