'use client';

import { useState } from 'react';
import {
  loadInspectorTab,
  saveInspectorTab,
  type InspectorTabKey,
} from '../lib/editor/inspectorSections';

/** Persists active contextual editor inspector tab for the current browser session. */
export function useInspectorSections(onLeaveBackground?: () => void) {
  const [activeTab, setActiveTab] = useState<InspectorTabKey>(() => loadInspectorTab());

  const selectTab = (tab: InspectorTabKey) => {
    setActiveTab(tab);
    saveInspectorTab(tab);
    if (tab !== 'background') onLeaveBackground?.();
  };

  return { activeTab, selectTab };
}
