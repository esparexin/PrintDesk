'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { SheetCanvasSpec } from '@printdesk/contracts';
import { attachPointerDragListeners } from '../lib/editor/canvasPointerDrag';
import { computeViewportSurfaceMetrics } from '../lib/editor/editorPlacementMoves';
import { isEditorTextInputTarget } from '../lib/editor/editorShortcuts';

const clampZoom = (v: number) => Math.min(2.5, Math.max(0.5, Number(v.toFixed(2))));

/** Manages auto-fitted paper sizing, scrollbar-free panning, and display-only canvas zoom. */
export function useCanvasViewportPanZoom(input: {
  canvasSpec: SheetCanvasSpec;
  sourcePreviewActive: boolean;
}) {
  const { canvasSpec, sourcePreviewActive } = input;
  const [viewportEl, setViewportEl] = useState<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  useEffect(() => {
    if (!viewportEl || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const r = viewportEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setViewportSize({ width: r.width, height: r.height });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(viewportEl);
    return () => ro.disconnect();
  }, [viewportEl]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.code !== 'Space' || ev.repeat || isEditorTextInputTarget(ev.target)) return;
      if (!document.querySelector('dialog[open], [role="dialog"]:not([hidden])'))
        setSpaceHeld(true);
    };
    const onKeyUp = (ev: KeyboardEvent) => ev.code === 'Space' && setSpaceHeld(false);
    const onBlur = () => setSpaceHeld(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  const metrics = useMemo(
    () => computeViewportSurfaceMetrics(canvasSpec, viewportSize, zoom),
    [canvasSpec, viewportSize, zoom],
  );
  const clampAxis = (v: number, max: number) => Math.min(max, Math.max(-max, v));
  const clampedPan = {
    x: clampAxis(pan.x, metrics.maxPanX),
    y: clampAxis(pan.y, metrics.maxPanY),
  };

  const panBy = useCallback(
    (dx: number, dy: number) =>
      setPan((prev) => ({
        x: Math.min(metrics.maxPanX, Math.max(-metrics.maxPanX, prev.x + dx)),
        y: Math.min(metrics.maxPanY, Math.max(-metrics.maxPanY, prev.y + dy)),
      })),
    [metrics.maxPanX, metrics.maxPanY],
  );

  useEffect(() => {
    if (!viewportEl) return;
    const onWheel = (ev: WheelEvent) => {
      if (sourcePreviewActive) return;
      if (ev.ctrlKey || ev.metaKey) {
        ev.preventDefault();
        setZoom((z) => clampZoom(z - ev.deltaY * 0.0025));
      } else if (metrics.maxPanX > 0 || metrics.maxPanY > 0) {
        ev.preventDefault();
        panBy(-ev.deltaX, -ev.deltaY);
      }
    };
    viewportEl.addEventListener('wheel', onWheel, { passive: false });
    return () => viewportEl.removeEventListener('wheel', onWheel);
  }, [metrics.maxPanX, metrics.maxPanY, panBy, sourcePreviewActive, viewportEl]);

  const startPanDrag = (ev: React.PointerEvent<HTMLElement>, onTapOutside?: () => void) => {
    const { clientX: sx, clientY: sy } = ev;
    const startPan = clampedPan;
    let moved = false;
    setIsPanning(true);
    attachPointerDragListeners(
      ev.currentTarget,
      ev.pointerId,
      (me) => {
        const dx = me.clientX - sx;
        const dy = me.clientY - sy;
        if (Math.hypot(dx, dy) >= 4) moved = true;
        if (moved) {
          setPan({
            x: clampAxis(startPan.x + dx, metrics.maxPanX),
            y: clampAxis(startPan.y + dy, metrics.maxPanY),
          });
        }
      },
      () => {
        setIsPanning(false);
        if (!moved) onTapOutside?.();
      },
    );
  };

  return {
    viewportRef: setViewportEl,
    zoom,
    pan: clampedPan,
    panMode,
    isPanActive: panMode || spaceHeld,
    isPanning,
    surfaceStyle: metrics.surfaceStyle,
    stepZoom: (delta: number) => setZoom((z) => clampZoom(z + delta)),
    fitView: () => (setZoom(1), setPan({ x: 0, y: 0 }), setPanMode(false)),
    togglePanMode: () => setPanMode((p) => !p),
    startPanDrag,
  };
}
