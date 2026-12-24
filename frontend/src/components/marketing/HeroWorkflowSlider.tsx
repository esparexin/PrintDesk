'use client';

import { useHeroCarousel } from '../../hooks/useHeroCarousel';
import { Button } from '../ui/Button';
import { HERO_SLIDE_TITLES, HeroSliderSlides } from './HeroSliderSlides';

/**
 * Seamless infinite-loop touch-swipe and pointer-drag hero showcase with zero external dependencies.
 */
export function HeroWorkflowSlider() {
  const {
    logicalIdx,
    viewportRef,
    trackRef,
    dragMode,
    goToSlide,
    stepSlide,
    beginDrag,
    moveDrag,
    endDrag,
  } = useHeroCarousel(HERO_SLIDE_TITLES.length);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="PrintDesk workflow highlights"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepSlide(1, true);
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepSlide(-1, true);
        }
      }}
      className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] shadow-[var(--shadow-sm)]"
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] bg-[var(--color-canvas)] px-3.5 py-2.5">
        <span className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
          {HERO_SLIDE_TITLES[logicalIdx]}
        </span>
        <span className="shrink-0 text-xs text-[var(--color-text-secondary)]">Swipe →</span>
      </div>

      <div
        ref={viewportRef}
        onTouchStart={(e) => {
          const touch = e.touches.item(0);
          if (e.touches.length === 1 && touch) beginDrag(touch.clientX, touch.clientY, 'touch');
        }}
        onTouchMove={(e) => {
          const touch = e.touches.item(0);
          if (dragMode.current.mode === 'touch' && e.touches.length === 1 && touch) {
            moveDrag(touch.clientX, touch.clientY);
          }
        }}
        onTouchEnd={() => dragMode.current.mode === 'touch' && endDrag()}
        onTouchCancel={() => dragMode.current.mode === 'touch' && endDrag()}
        onPointerDown={(e) => {
          if (e.pointerType === 'touch') return;
          beginDrag(e.clientX, e.clientY, 'mouse');
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => dragMode.current.mode === 'mouse' && moveDrag(e.clientX, e.clientY)}
        onPointerUp={() => dragMode.current.mode === 'mouse' && endDrag()}
        onPointerCancel={() => dragMode.current.mode === 'mouse' && endDrag()}
        className="cursor-grab touch-pan-y select-none overflow-hidden active:cursor-grabbing"
      >
        <div ref={trackRef} className="flex items-stretch">
          <HeroSliderSlides />
        </div>
      </div>

      <div className="flex items-center justify-center gap-1 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-3 py-1">
        {HERO_SLIDE_TITLES.map((label, idx) => (
          <Button
            key={label}
            variant="ghost"
            size="sm"
            aria-label={label}
            onClick={() => goToSlide(idx)}
            className="min-h-11 px-2 sm:min-h-9"
          >
            <span
              className={`h-2 rounded-full transition-all ${
                idx === logicalIdx
                  ? 'w-6 bg-[var(--color-accent)]'
                  : 'w-2 bg-[var(--color-border-strong)]'
              }`}
            />
          </Button>
        ))}
      </div>
    </div>
  );
}
