import type { FaceDetector, ImageSegmenter, WasmFileset } from '@mediapipe/tasks-vision';
import type { NormalizedFaceDetection, SegmentationConfidenceMask } from '@printdesk/editor-core';
import { fetchSameOriginText } from '../apiClient';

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

async function resolveSelfHostedWasmFileset(): Promise<{
  fileset: WasmFileset;
  revoke: () => void;
}> {
  const origin = typeof self !== 'undefined' && self.location ? self.location.origin : '';
  const code = await fetchSameOriginText(`${origin}${WASM_LOADER_BIN_PATH}`);
  const blobUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
  return {
    fileset: {
      wasmLoaderPath: blobUrl,
      wasmBinaryPath: `${origin}${WASM_BINARY_PATH}`,
    },
    revoke: () => URL.revokeObjectURL(blobUrl),
  };
}

/**
 * Dynamically imports @mediapipe/tasks-vision on demand and reuses one self-hosted WASM fileset.
 * Never makes external CDN requests and disposes task graphs cleanly when closed.
 */
export async function createMediaPipeSession(): Promise<LoadedMediaPipeSession> {
  const mp = await import('@mediapipe/tasks-vision');
  let filesetHandle: { fileset: WasmFileset; revoke: () => void } | null = null;
  let faceDetector: FaceDetector | null = null;
  let segmenter: ImageSegmenter | null = null;
  const origin = typeof self !== 'undefined' && self.location ? self.location.origin : '';

  const getFileset = async () => {
    if (!filesetHandle) {
      filesetHandle = await resolveSelfHostedWasmFileset();
    }
    return filesetHandle.fileset;
  };

  const getFaceDetector = async () => {
    if (faceDetector) return faceDetector;
    const wasm = await getFileset();
    faceDetector = await mp.FaceDetector.createFromOptions(wasm, {
      baseOptions: { modelAssetPath: `${origin}${FACE_MODEL_PATH}`, delegate: 'CPU' },
      runningMode: 'IMAGE',
      minDetectionConfidence: 0.45,
    });
    return faceDetector;
  };

  const getSegmenter = async () => {
    if (segmenter) return segmenter;
    const wasm = await getFileset();
    segmenter = await mp.ImageSegmenter.createFromOptions(wasm, {
      baseOptions: { modelAssetPath: `${origin}${SEGMENTER_MODEL_PATH}`, delegate: 'CPU' },
      runningMode: 'IMAGE',
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
    return segmenter;
  };

  return {
    async detectFaces(source, width, height) {
      const detector = await getFaceDetector();
      const result = detector.detect(source);
      const safeW = Math.max(1, width);
      const safeH = Math.max(1, height);
      return result.detections.map((d) => {
        const box = d.boundingBox;
        const kp = d.keypoints;
        return {
          x: (box?.originX ?? 0) / safeW,
          y: (box?.originY ?? 0) / safeH,
          width: (box?.width ?? 0) / safeW,
          height: (box?.height ?? 0) / safeH,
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
