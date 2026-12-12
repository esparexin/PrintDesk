import { ORDER_STATUSES } from '@printdesk/contracts';

export default function FoundationPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-3 px-6 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">PrintDesk</h1>
      <p className="text-sm text-[var(--color-text-secondary)]">
        Project foundation initialized. Order statuses configured: {ORDER_STATUSES.length}.
      </p>
    </main>
  );
}
