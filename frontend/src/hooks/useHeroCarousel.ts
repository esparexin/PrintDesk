'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

function isReducedMotionPreferred(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Seamless infinite-loop carousel controller supporting 1:1 touch swipe, pointer drag, and keyboard navigation.
 */
export function useHeroCarousel(totalSlides: number) {
  const [logicalIdx, setLogicalIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const posRef = useRef(1);
  const wrapTimerRef = useRef<number | null>(null);
  const dragRef = useRef({ active: false, mode: '', startX: 0, startY: 0, dx: 0, axis: '' });

  const setTrackPos = useCallback(
    (pos: number, animate = true) => {
      posRef.current = pos;
      const track = trackRef.current;
      if (!track) return;
      if (wrapTimerRef.current) window.clearTimeout(wrapTimerRef.current);
      const motion = animate && !isReducedMotionPreferred();
      track.style.transition = motion ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
      track.style.transform = `translate3d(-${pos * 100}%, 0, 0)`;
      setLogicalIdx((pos - 1 + totalSlides) % totalSlides);

      if (pos === 0 || pos === totalSlides + 1) {
        const jump = pos === 0 ? totalSlides : 1;
        const snap = () => {
          if (!trackRef.current) return;
          trackRef.current.style.transition = 'none';
          posRef.current = jump;
          trackRef.current.style.transform = `translate3d(-${jump * 100}%, 0, 0)`;
        };
        if (motion) wrapTimerRef.current = window.setTimeout(snap, 230);
        else snap();
      }
    },
    [totalSlides],
  );

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    if (track.children.length === totalSlides) {
      const firstClone = track.firstElementChild?.cloneNode(true) as HTMLElement;
      const lastClone = track.lastElementChild?.cloneNode(true) as HTMLElement;
      firstClone.setAttribute('aria-hidden', 'true');
      lastClone.setAttribute('aria-hidden', 'true');
      track.appendChild(firstClone);
      track.insertBefore(lastClone, track.firstElementChild);
    }
    track.style.transition = 'none';
    track.style.transform = 'translate3d(-100%, 0, 0)';
    return () => {
      if (wrapTimerRef.current) window.clearTimeout(wrapTimerRef.current);
    };
  }, [totalSlides]);

  const stepSlide = useCallback(
    (delta: number, userInitiated = true) => {
      if (userInitiated) setPaused(true);
      if (posRef.current === 0) setTrackPos(totalSlides, false);
      else if (posRef.current === totalSlides + 1) setTrackPos(1, false);
      setTrackPos(posRef.current + delta, true);
    },
    [setTrackPos, totalSlides],
  );

  useEffect(() => {
    if (paused || isReducedMotionPreferred()) return;
    const id = window.setInterval(() => {
      if (!dragRef.current.active) stepSlide(1, false);
    }, 3600);
    return () => window.clearInterval(id);
  }, [paused, stepSlide]);

  function beginDrag(x: number, y: number, mode: 'touch' | 'mouse') {
    setPaused(true);
    if (posRef.current === 0) setTrackPos(totalSlides, false);
    else if (posRef.current === totalSlides + 1) setTrackPos(1, false);
    dragRef.current = {
      active: true,
      mode,
      startX: x,
      startY: y,
      dx: 0,
      axis: mode === 'mouse' ? 'x' : '',
    };
  }

  function moveDrag(x: number, y: number) {
    const d = dragRef.current;
    const vp = viewportRef.current;
    const track = trackRef.current;
    if (!d.active || !vp || !track) return;
    const dx = x - d.startX;
    const dy = y - d.startY;
    if (!d.axis && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      d.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }
    if (d.axis !== 'x') return;
    d.dx = dx;
    track.style.transition = 'none';
    const pct = (dx / Math.max(1, vp.clientWidth)) * 100;
    track.style.transform = `translate3d(calc(-${posRef.current * 100}% + ${pct}%), 0, 0)`;
  }

  function endDrag() {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    if (d.axis !== 'x') return;
    const threshold = Math.min(48, Math.max(1, viewportRef.current?.clientWidth ?? 300) * 0.16);
    if (d.dx < -threshold) stepSlide(1, true);
    else if (d.dx > threshold) stepSlide(-1, true);
    else setTrackPos(posRef.current, true);
  }

  return {
    logicalIdx,
    viewportRef,
    trackRef,
    dragMode: dragRef,
    goToSlide: (idx: number) => {
      setPaused(true);
      setTrackPos(idx + 1, true);
    },
    stepSlide,
    beginDrag,
    moveDrag,
    endDrag,
  };
}
