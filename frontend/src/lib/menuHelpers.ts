import type { KeyboardEvent } from 'react';

/** Computes viewport-clamped fixed position for context menus. */
export function clampMenuAnchor(pt: { x: number; y: number }): { left: number; top: number } {
  if (typeof window === 'undefined') return { left: pt.x, top: pt.y };
  return {
    left: Math.max(8, Math.min(pt.x, window.innerWidth - 232)),
    top: Math.max(8, Math.min(pt.y, window.innerHeight - 280)),
  };
}

/** Moves focus across enabled menu items via ArrowUp/ArrowDown/Home/End keys. */
export function handleMenuArrowNavigation(
  event: KeyboardEvent<HTMLElement>,
  menuEl: HTMLElement | null,
): void {
  const enabled = Array.from(
    menuEl?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
  );
  if (enabled.length === 0) return;
  const idx = enabled.indexOf(document.activeElement as HTMLButtonElement);
  let next = -1;
  if (event.key === 'ArrowDown') next = (idx + 1) % enabled.length;
  else if (event.key === 'ArrowUp') next = (idx - 1 + enabled.length) % enabled.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = enabled.length - 1;
  if (next !== -1) {
    event.preventDefault();
    enabled[next]?.focus();
  }
}
