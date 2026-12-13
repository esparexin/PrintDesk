'use client';

import type { useEditorAiTools } from '../../hooks/useEditorAiTools';
import { Button } from '../ui/Button';
import { LoadingState } from '../ui/LoadingState';
import { StatusBanner } from '../ui/StatusBanner';

export function EditorAiFeedback({
  ai,
  locked,
}: {
  ai: ReturnType<typeof useEditorAiTools>;
  locked: boolean;
}) {
  const status = ai.feedback;
  if (!status) return null;
  if (status.phase === 'failed') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <StatusBanner tone="error" message={status.message} />
        {status.retryable && (
          <Button size="sm" variant="secondary" disabled={locked} onClick={ai.retryAi}>
            Try again
          </Button>
        )}
      </div>
    );
  }
  const message =
    status.phase === 'loading'
      ? 'Loading local photo tools…'
      : status.action === 'face'
        ? 'Detecting face…'
        : 'Removing background…';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <LoadingState message={message} />
      <Button size="sm" variant="secondary" onClick={ai.cancelAi}>
        Cancel
      </Button>
    </div>
  );
}
