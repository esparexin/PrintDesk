'use client';

import { useState } from 'react';
import {
  WORKSPACE_PREVIEW_ITEMS,
  WORKSPACE_TAB_OPTIONS,
  type WorkspaceTabKey,
} from '../../lib/site/homepageData';
import { TabList } from '../ui/TabList';
import { WorkspacePreviewGraphic } from './WorkspacePreviewGraphic';

/**
 * Box-free tabbed product preview using centralized WAI-ARIA TabList.
 */
export function WorkspaceExperienceSection() {
  const [tab, setTab] = useState<WorkspaceTabKey>('qr');
  const [hasInteracted, setHasInteracted] = useState(false);
  const active = WORKSPACE_PREVIEW_ITEMS[tab];

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-3">
        <h2 className="text-xl font-bold tracking-tight text-[var(--color-text-primary)] sm:text-2xl">
          Inside the workspace
        </h2>
        <TabList
          label="Workspace capabilities"
          items={WORKSPACE_TAB_OPTIONS}
          value={tab}
          onChange={(next) => {
            setHasInteracted(true);
            setTab(next);
          }}
          variant="subtle"
          size="sm"
          scrollable
        />
      </div>

      <div
        key={active.key}
        className={`${hasInteracted ? 'pd-step-enter ' : ''}grid grid-cols-1 gap-5 md:grid-cols-12 md:items-center`}
      >
        <div className="md:col-span-6">
          <h3 className="text-sm font-bold text-[var(--color-text-primary)]">{active.title}</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {active.description}
          </p>
        </div>
        <div className="md:col-span-6">
          <WorkspacePreviewGraphic tab={active.key} />
        </div>
      </div>
    </section>
  );
}
