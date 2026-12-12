import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'danger';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--color-accent)] text-[var(--color-accent-foreground)] hover:bg-[var(--color-accent-hover)] border-transparent',
  secondary:
    'bg-[var(--color-surface)] text-[var(--color-text-primary)] border-[var(--color-border-strong)] hover:bg-[var(--color-surface-subtle)]',
  danger:
    'bg-[var(--color-danger-bg)] text-[var(--color-danger)] border-[var(--color-danger-border)] hover:opacity-90',
};

/**
 * Computes consistent accessible button styling for both native buttons and action links.
 */
export function buttonClasses(variant: ButtonVariant = 'primary', extraClass = ''): string {
  return `inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${extraClass}`;
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  ref?: Ref<HTMLButtonElement>;
  children: ReactNode;
}

/**
 * Accessible button primitive with consistent contrast and 44px minimum touch target.
 */
export function Button({
  variant = 'primary',
  type = 'button',
  ref,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button ref={ref} type={type} className={buttonClasses(variant, className)} {...rest}>
      {children}
    </button>
  );
}

export interface LinkButtonProps {
  href: string;
  variant?: ButtonVariant;
  className?: string;
  children: ReactNode;
}

/**
 * Action link styled identically to interactive buttons while preserving semantic anchor navigation.
 */
export function LinkButton({
  href,
  variant = 'primary',
  className = '',
  children,
}: LinkButtonProps) {
  return (
    <Link href={href} className={buttonClasses(variant, className)}>
      {children}
    </Link>
  );
}
