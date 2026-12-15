'use client';

import { useEffect, useRef } from 'react';
import { clampMenuAnchor, handleMenuArrowNavigation } from '../../lib/menuHelpers';

export interface ActionMenuItem {
  id: string;
  label: string;
  shortcut?: string | undefined;
  disabled?: boolean | undefined;
  tone?: 'default' | 'danger' | undefined;
  onSelect: () => void;
}

export interface ActionMenuProps {
  label: string;
  items: readonly ActionMenuItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  anchorPoint?: { x: number; y: number } | null | undefined;
  triggerLabel?: string | undefined;
  disabled?: boolean | undefined;
  align?: 'left' | 'right' | undefined;
}

/** Accessible dropdown or viewport-clamped context menu with keyboard navigation and 44px targets. */
export function ActionMenu({
  label,
  items,
  open,
  onOpenChange,
  anchorPoint,
  triggerLabel,
  disabled = false,
  align = 'right',
}: ActionMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        onOpenChange(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onOpenChange(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onOpenChange]);

  const posClass = anchorPoint
    ? 'fixed z-40'
    : `absolute z-30 mt-1.5 ${align === 'left' ? 'left-0' : 'right-0'}`;

  return (
    <div ref={rootRef} className={triggerLabel ? 'relative inline-block' : ''}>
      {triggerLabel && (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={disabled}
          onClick={() => onOpenChange(!open)}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9"
        >
          <span>{triggerLabel}</span>
          <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
            <path
              d="M4 6l4 4 4-4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onKeyDown={(e) => handleMenuArrowNavigation(e, menuRef.current)}
          style={anchorPoint ? clampMenuAnchor(anchorPoint) : undefined}
          className={`${posClass} max-h-[75dvh] w-56 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] p-1.5 shadow-[var(--shadow-md)]`}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                onOpenChange(false);
                item.onSelect();
                triggerRef.current?.focus();
              }}
              className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 text-left text-xs font-medium disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-9 ${
                item.tone === 'danger'
                  ? 'text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]'
                  : 'text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]'
              }`}
            >
              <span>{item.label}</span>
              {item.shortcut && (
                <span className="text-[11px] font-normal text-[var(--color-text-secondary)]">
                  {item.shortcut}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
