import { AUTH_NAV_ROUTES } from '../../lib/site/navigation';
import { LinkButton } from '../ui/Button';

export interface FinalCtaSectionProps {
  heading?: string;
  description?: string;
}

/**
 * Focused closing registration call-to-action routing directly to passwordless shop setup.
 */
export function FinalCtaSection({
  heading = 'Ready to simplify your print counter?',
  description = 'Create your print shop account with quick email verification and set up your permanent counter QR code.',
}: FinalCtaSectionProps) {
  return (
    <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface-inverse)] px-5 py-7 text-[var(--color-text-inverse)] sm:px-10 sm:py-10">
      <div className="mx-auto flex max-w-2xl flex-col items-start gap-4 sm:items-center sm:text-center">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{heading}</h2>
        <p className="text-sm text-[var(--color-text-inverse-muted)] sm:text-base">{description}</p>
        <div className="mt-2 flex flex-wrap gap-3">
          <LinkButton href={AUTH_NAV_ROUTES.register} variant="primary">
            Register Your Shop Free
          </LinkButton>
          <LinkButton href={AUTH_NAV_ROUTES.login} variant="secondary">
            Operator Login
          </LinkButton>
        </div>
      </div>
    </section>
  );
}
