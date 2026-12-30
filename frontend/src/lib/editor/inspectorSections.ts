export type InspectorTabKey = 'transform' | 'enhancement' | 'background';

export const DEFAULT_INSPECTOR_TAB: InspectorTabKey = 'transform';

const TAB_SET = new Set<InspectorTabKey>(['transform', 'enhancement', 'background']);
const STORAGE_KEY = 'printdesk:editor-inspector-tab:v1';

/** Reads remembered active inspector tab from sessionStorage without storing order data. */
export function loadInspectorTab(): InspectorTabKey {
  if (typeof window === 'undefined') return DEFAULT_INSPECTOR_TAB;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    return raw && TAB_SET.has(raw as InspectorTabKey)
      ? (raw as InspectorTabKey)
      : DEFAULT_INSPECTOR_TAB;
  } catch {
    return DEFAULT_INSPECTOR_TAB;
  }
}

/** Persists active inspector tab for the current browser session. */
export function saveInspectorTab(tab: InspectorTabKey): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEY, tab);
  } catch {
    // Ignore storage quota or private-browsing failures.
  }
}
