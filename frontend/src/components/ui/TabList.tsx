'use client';

import { useRef, type KeyboardEvent } from 'react';

export interface TabOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export type TabListVariant = 'subtle' | 'solid' | 'segmented';
export type TabListSize = 'md' | 'sm';

export interface TabListProps<T extends string> {
  label: string;
  items: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: TabListVariant;
  size?: TabListSize;
  scrollable?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<TabListSize, string> = {
  md: 'min-h-11 px-3 py-1.5 text-xs sm:text-sm',
  sm: 'min-h-11 px-2.5 py-1 text-xs sm:min-h-9',
};

function getTabToneClass(variant: TabListVariant, active: boolean): string {
  if (variant === 'solid') {
    return active
      ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-[var(--color-accent-foreground)]'
      : 'border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]';
  }
  if (variant === 'segmented') {
    return active
      ? 'border-[var(--color-border-strong)] bg-[var(--color-surface)] text-[var(--color-text-primary)] shadow-[var(--shadow-sm)]'
      : 'border-transparent bg-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]';
  }
  return active
    ? 'border-[var(--color-accent)] bg-[var(--color-accent-subtle)] text-[var(--color-accent)]'
    : 'border-[var(--color-border-subtle)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]';
}

/**
 * Accessible WAI-ARIA tab strip supporting arrow-key navigation and consistent touch targets.
 */
export function TabList<T extends string>({
  label,
  items,
  value,
  onChange,
  variant = 'subtle',
  size = 'md',
  scrollable = false,
  className = '',
}: TabListProps<T>) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function findNextEnabledIndex(start: number, step: 1 | -1): number {
    for (let offset = 1; offset <= items.length; offset += 1) {
      const candidate = (start + step * offset + items.length) % items.length;
      if (!items[candidate]?.disabled) return candidate;
    }
    return -1;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = -1;
    if (event.key === 'ArrowRight') nextIndex = findNextEnabledIndex(index, 1);
    else if (event.key === 'ArrowLeft') nextIndex = findNextEnabledIndex(index, -1);
    else if (event.key === 'Home') nextIndex = items.findIndex((item) => !item.disabled);
    else if (event.key === 'End') {
      for (let i = items.length - 1; i >= 0; i -= 1) {
        if (!items[i]?.disabled) {
          nextIndex = i;
          break;
        }
      }
    }
    if (nextIndex === -1) return;
    const target = items[nextIndex];
    if (target && !target.disabled) {
      event.preventDefault();
      onChange(target.value);
      tabRefs.current[nextIndex]?.focus();
    }
  }

  const containerTone =
    variant === 'segmented'
      ? 'rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-subtle)] p-1'
      : '';

  return (
    <div
      role="tablist"
      aria-label={label}
      className={`flex gap-1.5 ${scrollable ? 'min-w-0 overflow-x-auto sm:flex-wrap' : 'flex-wrap'} ${containerTone} ${className}`}
    >
      {items.map((item, idx) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            disabled={item.disabled}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-[var(--radius-md)] border font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${SIZE_CLASSES[size]} ${getTabToneClass(variant, active)}`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
