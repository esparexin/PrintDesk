import Link from 'next/link';
import { PUBLIC_ROUTE_REGISTRY } from '../../lib/seo/routes';

/** Concise non-blocking legal & expiry disclosure shown on the guest customer upload form. */
export function CustomerUploadNotice() {
  return (
    <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
      No account needed; files expire automatically. By sending files, you confirm you are
      authorized to print them (18+ or with guardian consent). See{' '}
      <Link href={PUBLIC_ROUTE_REGISTRY.legal.path} className="underline underline-offset-2">
        Legal Centre
      </Link>{' '}
      &amp;{' '}
      <Link href={PUBLIC_ROUTE_REGISTRY.privacy.path} className="underline underline-offset-2">
        Privacy Policy
      </Link>
      .
    </p>
  );
}
