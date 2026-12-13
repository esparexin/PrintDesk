import type { NormalizedFaceDetection } from '@printdesk/editor-core';
import { installWorkerSameOriginGuard } from '../apiClient';
import { createMediaPipeSession, type LoadedMediaPipeSession } from './mediapipeTasks';

installWorkerSameOriginGuard();

export type AiWorkerRequest =
  | { id: number; kind: 'detect_face'; bitmap: ImageBitmap }
  | { id: number; kind: 'segment_portrait'; bitmap: ImageBitmap }
  | { id: number; kind: 'dispose' };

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
  | { id: number; ok: false; message: string };

let sessionPromise: Promise<LoadedMediaPipeSession> | null = null;

async function getSession() {
  if (!sessionPromise) sessionPromise = createMediaPipeSession();
  return sessionPromise;
}

self.addEventListener('message', async (ev: MessageEvent<AiWorkerRequest>) => {
  const msg = ev.data;
  if (msg.kind === 'dispose') {
    const s = await sessionPromise?.catch(() => null);
    s?.close();
    sessionPromise = null;
    self.close();
    return;
  }

  try {
    const session = await getSession();
    if (msg.kind === 'detect_face') {
      const faces = await session.detectFaces(msg.bitmap, msg.bitmap.width, msg.bitmap.height);
      const reply: AiWorkerResponse = { id: msg.id, ok: true, kind: 'detect_face', faces };
      self.postMessage(reply);
    } else {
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
    }
  } catch (err) {
    const reply: AiWorkerResponse = {
      id: msg.id,
      ok: false,
      message: err instanceof Error ? err.message : 'Local AI processing failed.',
    };
    self.postMessage(reply);
  } finally {
    msg.bitmap.close();
  }
});
