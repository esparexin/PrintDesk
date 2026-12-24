import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

type ActionButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonVariant = ActionButtonVariant | 'canvas';
export type ButtonSize = 'md' | 'sm';

const VARIANT_CLASSES: Record<ActionButtonVariant, string> = {
  primary:
    'bg-[var(--color-accent)] text-[var(--color-accent-foreground)] hover:bg-[var(--color-accent-hover)] border-transparent',
  secondary:
    'bg-[var(--color-surface)] text-[var(--color-text-primary)] border-[var(--color-border-strong)] hover:bg-[var(--color-surface-subtle)]',
  danger:
    'bg-[var(--color-danger-bg)] text-[var(--color-danger)] border-[var(--color-danger-border)] hover:opacity-90',
  ghost:
    'bg-transparent text-[var(--color-text-secondary)] border-transparent hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'min-h-11 px-4 py-2 text-sm',
  sm: 'min-h-11 px-2.5 py-1.5 text-xs sm:min-h-9',
};

/**
 * Computes consistent accessible button styling for both native buttons and action links.
 */
export function buttonClasses(
  variant: ButtonVariant = 'primary',
  extraClass = '',
  size: ButtonSize = 'md',
): string {
  if (variant === 'canvas') {
    return `absolute touch-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${extraClass}`;
  }
  return `inline-flex cursor-pointer items-center justify-center rounded-[var(--radius-md)] border font-medium transition-[background-color,border-color,color,transform] duration-100 motion-safe:active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${extraClass}`;
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  ref?: Ref<HTMLButtonElement>;
  children?: ReactNode;
}

/**
 * Accessible button primitive with consistent contrast and 44px minimum touch target.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  ref,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button ref={ref} type={type} className={buttonClasses(variant, className, size)} {...rest}>
      {children}
    </button>
  );
}

export interface LinkButtonProps {
  href: string;
  variant?: ActionButtonVariant;
  size?: ButtonSize;
  className?: string;
  children?: ReactNode;
}

/**
 * Action link styled identically to interactive buttons while preserving semantic anchor navigation.
 */
export function LinkButton({
  href,
  variant = 'primary',
  size = 'md',
  className = '',
  children,
}: LinkButtonProps) {
  return (
    <Link href={href} className={buttonClasses(variant, className, size)}>
      {children}
    </Link>
  );
}
