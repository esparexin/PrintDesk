'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Button } from './Button';

export interface WorkspaceNavItem<K extends string> {
  key: K;
  label: string;
}

export interface WorkspaceTopNavProps<K extends string> {
  ariaLabel: string;
  items: readonly WorkspaceNavItem<K>[];
  activeKey: K;
  onSelect: (key: K) => void;
}

/** Responsive horizontal top navigation bar with mobile modal drawer for narrow viewports. */
export function WorkspaceTopNav<K extends string>({
  ariaLabel,
  items,
  activeKey,
  onSelect,
}: WorkspaceTopNavProps<K>) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const drawerId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) dialog.showModal();
    else if (!drawerOpen && dialog.open) dialog.close();
  }, [drawerOpen]);

  if (items.length === 0) return null;

  const activeItem = items.find((item) => item.key === activeKey) ?? items[0];
  const closeDrawer = () => (setDrawerOpen(false), triggerRef.current?.focus());

  return (
    <div className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-2 py-1 md:px-3">
      <div className="flex items-center justify-between gap-2 md:hidden">
        <p className="truncate px-1 text-sm font-semibold text-[var(--color-text-primary)]">
          {activeItem?.label ?? ''}
        </p>
        <Button
          ref={triggerRef}
          variant="secondary"
          size="sm"
          aria-expanded={drawerOpen}
          aria-controls={drawerId}
          onClick={() => setDrawerOpen(true)}
        >
          Menu
        </Button>
      </div>

      <dialog
        ref={dialogRef}
        id={drawerId}
        aria-label={ariaLabel}
        onCancel={(e) => (e.preventDefault(), closeDrawer())}
        onClick={(e) => e.target === dialogRef.current && closeDrawer()}
        className="m-0 h-dvh max-h-dvh w-[min(20rem,84dvw)] max-w-none border-r border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 text-[var(--color-text-primary)] shadow-[var(--shadow-md)] md:hidden"
      >
        <div className="mb-3 flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-2">
          <span className="text-sm font-semibold text-[var(--color-text-primary)]">
            {ariaLabel}
          </span>
          <Button variant="secondary" size="sm" autoFocus onClick={closeDrawer}>
            Close
          </Button>
        </div>
        <nav aria-label={`${ariaLabel} mobile`}>
          <ul role="list" className="flex flex-col gap-1">
            {items.map((item) => {
              const active = item.key === activeKey;
              return (
                <li key={item.key}>
                  <button
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => (onSelect(item.key), closeDrawer())}
                    className={`flex min-h-11 w-full cursor-pointer items-center rounded-[var(--radius-md)] border-l-2 px-3 py-2 text-left text-sm transition-colors ${
                      active
                        ? 'border-l-[var(--color-accent)] bg-[var(--color-accent-subtle)] font-semibold text-[var(--color-accent)]'
                        : 'border-l-transparent font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </dialog>

      <nav aria-label={ariaLabel} className="hidden md:block">
        <ul role="list" className="flex flex-wrap items-center gap-1">
          {items.map((item) => {
            const active = item.key === activeKey;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelect(item.key)}
                  className={`inline-flex min-h-10 cursor-pointer items-center whitespace-nowrap rounded-t-[var(--radius-md)] border-b-2 px-3 py-1.5 text-sm transition-colors ${
                    active
                      ? 'border-b-[var(--color-accent)] bg-[var(--color-accent-subtle)] font-semibold text-[var(--color-accent)]'
                      : 'border-b-transparent font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
