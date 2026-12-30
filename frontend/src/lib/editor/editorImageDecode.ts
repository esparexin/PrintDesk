import type { OperatorOrderFileDto } from '@printdesk/contracts';
import { computeAutoEnhanceAdjustments, computeLaplacianBlurScore } from '@printdesk/editor-core';
import { computeWorkingImageDimensions } from '@printdesk/print-engine';
import type { LoadedEditorSourceAsset } from './imageResourcePool';

async function decodeImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode customer image.'));
    img.src = objectUrl;
  });
}

function drawPreviewSurface(
  source: CanvasImageSource,
  naturalWidth: number,
  naturalHeight: number,
): HTMLCanvasElement {
  const { width, height } = computeWorkingImageDimensions(naturalWidth, naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);
  }
  return canvas;
}

/** Decodes a fetched image blob into a bounded preview surface and computes blur/enhance hints. */
export async function buildLoadedEditorAsset(
  file: OperatorOrderFileDto,
  blob: Blob,
): Promise<LoadedEditorSourceAsset> {
  const objectUrl = URL.createObjectURL(blob);
  try {
    let naturalWidth = 1;
    let naturalHeight = 1;
    let previewCanvas: HTMLCanvasElement;
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(blob);
      try {
        naturalWidth = bitmap.width;
        naturalHeight = bitmap.height;
        previewCanvas = drawPreviewSurface(bitmap, naturalWidth, naturalHeight);
      } finally {
        bitmap.close();
      }
    } else {
      const img = await decodeImageElement(objectUrl);
      naturalWidth = img.naturalWidth || 1;
      naturalHeight = img.naturalHeight || 1;
      previewCanvas = drawPreviewSurface(img, naturalWidth, naturalHeight);
    }

    const ctx = previewCanvas.getContext('2d', { willReadFrequently: true });
    const imgData = ctx?.getImageData(0, 0, previewCanvas.width, previewCanvas.height);
    const blurScore = imgData
      ? computeLaplacianBlurScore(imgData.data, previewCanvas.width, previewCanvas.height)
      : 100;
    const suggestedAutoEnhance = imgData
      ? computeAutoEnhanceAdjustments(imgData.data)
      : computeAutoEnhanceAdjustments(new Uint8ClampedArray());

    return {
      file,
      blob,
      objectUrl,
      naturalWidth,
      naturalHeight,
      previewCanvas,
      blurScore,
      suggestedAutoEnhance,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/** Encodes a lightweight bounded thumbnail object URL without retaining full-res buffers. */
export async function createThumbnailObjectUrl(
  blob: Blob,
  maxEdgePx = 160,
): Promise<string | null> {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return null;
  let objectUrlToRevoke: string | null = null;
  let source: CanvasImageSource;
  let natW: number;
  let natH: number;
  let bitmap: ImageBitmap | null = null;
  try {
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(blob);
      natW = bitmap.width || 1;
      natH = bitmap.height || 1;
      source = bitmap;
    } else {
      objectUrlToRevoke = URL.createObjectURL(blob);
      const img = await decodeImageElement(objectUrlToRevoke);
      natW = img.naturalWidth || 1;
      natH = img.naturalHeight || 1;
      source = img;
    }
    const scale = Math.min(1, maxEdgePx / Math.max(natW, natH));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(natW * scale));
    canvas.height = Math.max(1, Math.round(natH * scale));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'medium';
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    }
    const thumbBlob = await new Promise<Blob | null>((res) =>
      canvas.toBlob(res, 'image/jpeg', 0.8),
    );
    canvas.width = 0;
    canvas.height = 0;
    return thumbBlob ? URL.createObjectURL(thumbBlob) : null;
  } finally {
    bitmap?.close();
    if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
  }
}
