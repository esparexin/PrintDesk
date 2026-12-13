'use client';

import { useState } from 'react';
import {
  loadInspectorSections,
  saveInspectorSections,
  type InspectorSectionKey,
} from '../lib/editor/inspectorSections';

/** Persists editor inspector section disclosure state for the current browser session. */
export function useInspectorSections(onLeaveBackdrop?: () => void) {
  const [sections, setSections] = useState(() => loadInspectorSections());

  const toggleSection = (key: InspectorSectionKey, open: boolean) => {
    setSections((prev) => {
      const next = { ...prev, [key]: open };
      saveInspectorSections(next);
      return next;
    });
    if (key !== 'backdrop' && open) onLeaveBackdrop?.();
  };

  return { sections, toggleSection };
}
