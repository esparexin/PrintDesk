'use client';

import dynamic from 'next/dynamic';
import { LoadingState } from '../ui/LoadingState';

/** Lazy-loaded PhotoEditorWorkspace isolating editor, canvas, workers, and print-engine from non-editor routes. */
export const LazyPhotoEditorWorkspace = dynamic(
  () => import('./PhotoEditorWorkspace').then((m) => m.PhotoEditorWorkspace),
  { ssr: false, loading: () => <LoadingState message="Opening photo editor…" /> },
);
