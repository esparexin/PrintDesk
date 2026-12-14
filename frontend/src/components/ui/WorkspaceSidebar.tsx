'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';

export interface WorkspaceSidebarItem<K extends string> {
  key: K;
  label: string;
  groupLabel?: string | undefined;
}

export interface WorkspaceSidebarProps<K extends string> {
  ariaLabel: string;
  items: readonly WorkspaceSidebarItem<K>[];
  activeKey: K;
  onSelect: (key: K) => void;
  header?: ReactNode | undefined;
  footer?: ReactNode | undefined;
}

function SidebarNavContent<K extends string>({
  ariaLabel,
  items,
  activeKey,
  onSelect,
  header,
  footer,
}: WorkspaceSidebarProps<K>) {
  return (
    <div className="flex h-full flex-col gap-3">
      {header && <div className="border-b border-[var(--color-border-subtle)] pb-3">{header}</div>}
      <nav aria-label={ariaLabel} className="flex-1">
        <ul role="list" className="flex flex-col gap-1">
          {items.map((item, index) => {
            const active = item.key === activeKey;
            const showGroup = Boolean(
              item.groupLabel && item.groupLabel !== items[index - 1]?.groupLabel,
            );
            return (
              <li
                key={item.key}
                className={
                  showGroup && index > 0
                    ? 'mt-2 border-t border-[var(--color-border-subtle)] pt-2'
                    : ''
                }
              >
                {showGroup && (
                  <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                    {item.groupLabel}
                  </p>
                )}
                <button
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onSelect(item.key)}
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
      {footer && <div className="border-t border-[var(--color-border-subtle)] pt-3">{footer}</div>}
    </div>
  );
}

/** Responsive vertical sidebar navigation: sticky desktop rail and native modal drawer on mobile/tablet. */
export function WorkspaceSidebar<K extends string>(props: WorkspaceSidebarProps<K>) {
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

  const activeItem = props.items.find((item) => item.key === props.activeKey) ?? props.items[0];
  const closeDrawer = () => (setDrawerOpen(false), triggerRef.current?.focus());

  return (
    <>
      <div className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-3 py-2.5 lg:hidden">
        {props.header && (
          <div className="border-b border-[var(--color-border-subtle)] pb-2">{props.header}</div>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--color-text-secondary)]">
              {props.ariaLabel}
            </p>
            <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
              {activeItem?.label ?? ''}
            </p>
          </div>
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
      </div>
      <dialog
        ref={dialogRef}
        id={drawerId}
        aria-label={props.ariaLabel}
        onCancel={(e) => (e.preventDefault(), closeDrawer())}
        onClick={(e) => e.target === dialogRef.current && closeDrawer()}
        className="m-0 h-dvh max-h-dvh w-[min(20rem,84dvw)] max-w-none border-r border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-4 text-[var(--color-text-primary)] shadow-[var(--shadow-md)] lg:hidden"
      >
        <div className="mb-3 flex items-center justify-between border-b border-[var(--color-border-subtle)] pb-2">
          <span className="text-sm font-semibold text-[var(--color-text-primary)]">
            {props.ariaLabel}
          </span>
          <Button variant="secondary" size="sm" autoFocus onClick={closeDrawer}>
            Close
          </Button>
        </div>
        <SidebarNavContent
          {...props}
          header={undefined}
          onSelect={(key) => (props.onSelect(key), closeDrawer())}
        />
      </dialog>
      <aside className="hidden w-60 shrink-0 rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-3 shadow-[var(--shadow-sm)] lg:sticky lg:top-3 lg:block">
        <SidebarNavContent {...props} />
      </aside>
    </>
  );
}
