'use client';

import { useEffect, type RefObject } from 'react';

/**
 * Locks both root html and body scroll while an overlay drawer is open, preventing background scroll chaining.
 */
export function useDrawerScrollLock(
  open: boolean,
  overlayRef: RefObject<HTMLDivElement | null>,
  navRef: RefObject<HTMLElement | null>,
  onEscape: () => void,
) {
  useEffect(() => {
    if (!open) return;
    const savedY = window.scrollY;
    const htmlStyle = document.documentElement.style;
    const bodyStyle = document.body.style;
    const prev = {
      htmlOverflow: htmlStyle.overflow,
      htmlOverscroll: htmlStyle.overscrollBehavior,
      bodyOverflow: bodyStyle.overflow,
      bodyPosition: bodyStyle.position,
      bodyTop: bodyStyle.top,
      bodyLeft: bodyStyle.left,
      bodyRight: bodyStyle.right,
    };

    htmlStyle.overflow = 'hidden';
    htmlStyle.overscrollBehavior = 'none';
    bodyStyle.overflow = 'hidden';
    bodyStyle.position = 'fixed';
    bodyStyle.top = `-${savedY}px`;
    bodyStyle.left = '0';
    bodyStyle.right = '0';

    const blockBgScroll = (event: WheelEvent | TouchEvent) => {
      const nav = navRef.current;
      const target = event.target as Node | null;
      const canNavScroll = Boolean(
        nav && target && nav.contains(target) && nav.scrollHeight > nav.clientHeight,
      );
      if (!canNavScroll) event.preventDefault();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onEscape();
    };

    const overlay = overlayRef.current;
    overlay?.addEventListener('wheel', blockBgScroll, { passive: false });
    overlay?.addEventListener('touchmove', blockBgScroll, { passive: false });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      overlay?.removeEventListener('wheel', blockBgScroll);
      overlay?.removeEventListener('touchmove', blockBgScroll);
      window.removeEventListener('keydown', handleKeyDown);
      htmlStyle.overflow = prev.htmlOverflow;
      htmlStyle.overscrollBehavior = prev.htmlOverscroll;
      bodyStyle.overflow = prev.bodyOverflow;
      bodyStyle.position = prev.bodyPosition;
      bodyStyle.top = prev.bodyTop;
      bodyStyle.left = prev.bodyLeft;
      bodyStyle.right = prev.bodyRight;
      window.scrollTo(0, savedY);
    };
  }, [open, overlayRef, navRef, onEscape]);
}
