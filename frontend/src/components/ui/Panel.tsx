import type { ReactNode } from 'react';

export type PanelPadding = 'none' | 'sm' | 'md' | 'lg';
export type PanelTone = 'surface' | 'subtle';

const PADDING_CLASSES: Record<PanelPadding, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

const TONE_CLASSES: Record<PanelTone, string> = {
  surface: 'bg-[var(--color-surface)]',
  subtle: 'bg-[var(--color-surface-subtle)]',
};

export interface PanelProps {
  children?: ReactNode;
  padding?: PanelPadding;
  tone?: PanelTone;
  className?: string;
  as?: 'div' | 'section';
}

/**
 * Standard light surface container enforcing consistent PrintDesk border, radius, and padding tokens.
 */
export function Panel({
  children,
  padding = 'md',
  tone = 'surface',
  className = '',
  as: Tag = 'section',
}: PanelProps) {
  return (
    <Tag
      className={`rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] ${TONE_CLASSES[tone]} ${PADDING_CLASSES[padding]} ${className}`}
    >
      {children}
    </Tag>
  );
}
