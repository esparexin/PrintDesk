import type { ReactNode } from 'react';

export interface PanelProps {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'section';
}

/**
 * Standard light surface container enforcing consistent PrintDesk border, radius, and padding tokens.
 */
export function Panel({ children, className = '', as: Tag = 'section' }: PanelProps) {
  return (
    <Tag
      className={`rounded-[var(--radius-lg)] border border-[var(--color-border-subtle)] bg-[var(--color-surface)] p-5 sm:p-6 ${className}`}
    >
      {children}
    </Tag>
  );
}
