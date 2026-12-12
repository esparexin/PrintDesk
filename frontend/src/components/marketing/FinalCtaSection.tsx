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
  description = 'Create your print shop account with email OTP verification and download your permanent counter QR code.',
}: FinalCtaSectionProps) {
  return (
    <section className="rounded-[var(--radius-lg)] bg-[#101828] px-6 py-10 text-white sm:px-10 sm:py-12">
      <div className="mx-auto flex max-w-2xl flex-col items-start gap-4 sm:items-center sm:text-center">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{heading}</h2>
        <p className="text-sm text-[#D0D5DD] sm:text-base">{description}</p>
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
