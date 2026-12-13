import type { FaceDetector, ImageSegmenter, WasmFileset } from '@mediapipe/tasks-vision';
import type { NormalizedFaceDetection, SegmentationConfidenceMask } from '@printdesk/editor-core';
import { fetchSameOriginText } from '../apiClient';
import { isAllowedSameOriginAssetUrl } from './workerFetchGuard';

const WASM_LOADER_BIN_PATH = '/vendor/mediapipe/wasm/vision_wasm_internal.bin';
const WASM_BINARY_PATH = '/vendor/mediapipe/wasm/vision_wasm_internal.wasm';
const FACE_MODEL_PATH = '/vendor/mediapipe/models/blaze_face_short_range.tflite';
const SEGMENTER_MODEL_PATH = '/vendor/mediapipe/models/selfie_segmenter.tflite';

export interface LoadedMediaPipeSession {
  detectFaces(
    source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas,
    width: number,
    height: number,
  ): Promise<NormalizedFaceDetection[]>;
  segmentPortrait(
    source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas,
  ): Promise<SegmentationConfidenceMask>;
  close(): void;
}

function resolveValidatedAssetUrl(assetPath: string, origin: string): string {
  if (!isAllowedSameOriginAssetUrl(assetPath, origin)) {
    throw new Error('Blocked unauthorized or non-same-origin AI asset path.');
  }
  return new URL(assetPath, origin).href;
}

async function resolveSelfHostedWasmFileset(origin: string): Promise<{
  fileset: WasmFileset;
  revoke: () => void;
}> {
  const loaderUrl = resolveValidatedAssetUrl(WASM_LOADER_BIN_PATH, origin);
  const wasmUrl = resolveValidatedAssetUrl(WASM_BINARY_PATH, origin);
  const code = await fetchSameOriginText(loaderUrl);
  const blobUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
  return {
    fileset: { wasmLoaderPath: blobUrl, wasmBinaryPath: wasmUrl },
    revoke: () => URL.revokeObjectURL(blobUrl),
  };
}

/**
 * Dynamically imports @mediapipe/tasks-vision inside the worker and reuses one self-hosted WASM fileset.
 * Never makes external CDN requests and disposes task graphs cleanly when closed or on init failure.
 */
export async function createMediaPipeSession(): Promise<LoadedMediaPipeSession> {
  const origin = typeof self !== 'undefined' && self.location ? self.location.origin : '';
  if (!isAllowedSameOriginAssetUrl(WASM_LOADER_BIN_PATH, origin)) {
    throw new Error('Same-origin worker context is required for local AI processing.');
  }
  const mp = await import('@mediapipe/tasks-vision');
  let filesetHandle: { fileset: WasmFileset; revoke: () => void } | null = null;
  let faceDetector: FaceDetector | null = null;
  let segmenter: ImageSegmenter | null = null;

  const getFileset = async () => {
    if (!filesetHandle) {
      filesetHandle = await resolveSelfHostedWasmFileset(origin);
    }
    return filesetHandle.fileset;
  };

  const getFaceDetector = async () => {
    if (faceDetector) return faceDetector;
    const wasm = await getFileset();
    try {
      faceDetector = await mp.FaceDetector.createFromOptions(wasm, {
        baseOptions: {
          modelAssetPath: resolveValidatedAssetUrl(FACE_MODEL_PATH, origin),
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.45,
      });
      return faceDetector;
    } catch (err) {
      if (!segmenter) {
        filesetHandle?.revoke();
        filesetHandle = null;
      }
      throw err;
    }
  };

  const getSegmenter = async () => {
    if (segmenter) return segmenter;
    const wasm = await getFileset();
    try {
      segmenter = await mp.ImageSegmenter.createFromOptions(wasm, {
        baseOptions: {
          modelAssetPath: resolveValidatedAssetUrl(SEGMENTER_MODEL_PATH, origin),
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        outputConfidenceMasks: true,
        outputCategoryMask: false,
      });
      return segmenter;
    } catch (err) {
      if (!faceDetector) {
        filesetHandle?.revoke();
        filesetHandle = null;
      }
      throw err;
    }
  };

  return {
    async detectFaces(source, width, height) {
      if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
        throw new Error('Valid frame dimensions are required for face detection.');
      }
      const detector = await getFaceDetector();
      const result = detector.detect(source);
      return result.detections.map((d) => {
        const box = d.boundingBox;
        const kp = d.keypoints;
        return {
          x: (box?.originX ?? 0) / width,
          y: (box?.originY ?? 0) / height,
          width: (box?.width ?? 0) / width,
          height: (box?.height ?? 0) / height,
          score: d.categories[0]?.score ?? 0,
          leftEye: kp?.[1] ? { x: kp[1].x, y: kp[1].y } : undefined,
          rightEye: kp?.[0] ? { x: kp[0].x, y: kp[0].y } : undefined,
        };
      });
    },
    async segmentPortrait(source) {
      const seg = await getSegmenter();
      return new Promise<SegmentationConfidenceMask>((resolve, reject) => {
        seg.segment(source, (res) => {
          try {
            const masks = res.confidenceMasks;
            const target = masks && masks.length > 1 ? masks[1] : masks?.[0];
            if (!target) throw new Error('Segmentation model produced no confidence mask.');
            const floats = new Float32Array(target.getAsFloat32Array());
            resolve({ width: target.width, height: target.height, data: floats });
          } catch (err) {
            reject(err);
          } finally {
            res.close();
          }
        });
      });
    },
    close() {
      faceDetector?.close();
      segmenter?.close();
      filesetHandle?.revoke();
      faceDetector = null;
      segmenter = null;
      filesetHandle = null;
    },
  };
}
