import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_LOCAL_VARS = new Set([
  '--font-sans',
  '--slider-track-size',
  '--slider-thumb-size',
  '--slider-progress',
]);
const HEX_EXCEPTIONS = new Set([
  'frontend/src/app/globals.css',
  'frontend/src/components/editor/PhotoEditorBackgroundPanel.tsx',
]);
const RAW_BUTTON_ALLOW = new Set([
  'frontend/src/components/shop/OrderDetailFileList.tsx',
  'frontend/src/components/shop/OrderQueueDesktopTable.tsx',
  'frontend/src/components/shop/OrderQueueList.tsx',
]);
const RAW_FIELD_ALLOW = new Set([
  'frontend/src/components/storefront/FileDropzone.tsx',
  'frontend/src/components/editor/PhotoEditorBackgroundPanel.tsx',
  'frontend/src/components/editor/PhotoEditorSheetPanel.tsx',
  'frontend/src/components/editor/PhysicalDimensionInputs.tsx',
  'frontend/src/components/editor/SheetAutoArrangeBar.tsx',
]);
const NO_BODY_API_ALLOW = new Set(['frontend/src/lib/api/savedLayouts.ts']);
const DISPLAY_CLASSES = new Set([
  'block',
  'inline-block',
  'inline',
  'flex',
  'inline-flex',
  'grid',
  'hidden',
]);
const ALIGN_CLASSES = new Set(['text-left', 'text-center', 'text-right']);

function checkClassConflicts(tokens, rel, errors) {
  const byPrefix = new Map();
  for (const tok of tokens) {
    const idx = tok.lastIndexOf(':');
    const prefix = idx === -1 ? '' : tok.slice(0, idx);
    const base = idx === -1 ? tok : tok.slice(idx + 1);
    const list = byPrefix.get(prefix) ?? [];
    list.push(base);
    byPrefix.set(prefix, list);
  }
  for (const [prefix, list] of byPrefix.entries()) {
    const displays = [...new Set(list.filter((c) => DISPLAY_CLASSES.has(c)))];
    if (displays.length > 1) {
      errors.push(
        `Conflicting display utilities (${displays.join(', ')}) at "${prefix || 'base'}" in ${rel}`,
      );
    }
    const aligns = [...new Set(list.filter((c) => ALIGN_CLASSES.has(c)))];
    if (aligns.length > 1) {
      errors.push(
        `Conflicting text alignment (${aligns.join(', ')}) at "${prefix || 'base'}" in ${rel}`,
      );
    }
  }
}

export function collectUiGovernanceErrors(rootDir, frontendFiles) {
  const errors = [];
  const cssPath = path.join(rootDir, 'frontend/src/app/globals.css');
  const cssContent = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';
  const definedVars = new Set([...cssContent.matchAll(/--[a-z0-9-]+(?=\s*:)/g)].map((m) => m[0]));
  for (const localVar of ALLOWED_LOCAL_VARS) definedVars.add(localVar);

  for (const fullPath of frontendFiles) {
    const rel = path.relative(rootDir, fullPath).split(path.sep).join('/');
    if (/^frontend\/src\/lib\/api\/[^/]+\.ts$/.test(rel)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      const calls = content.match(/\bapiRequest\s*</g)?.length ?? 0;
      const schemas = content.match(/\bresponseSchema\s*:/g)?.length ?? 0;
      const allowedVoid = NO_BODY_API_ALLOW.has(rel) ? 1 : 0;
      if (calls > schemas + allowedVoid) {
        errors.push(`Unvalidated apiRequest() without responseSchema in ${rel}`);
      }
      continue;
    }
    if (!/^frontend\/src\/(?:app|components)\//.test(rel)) continue;
    if (!/\.(?:tsx|ts|css)$/.test(rel)) continue;

    const content = fs.readFileSync(fullPath, 'utf8');
    for (const m of content.matchAll(/var\((--[a-z0-9-]+)\)/g)) {
      if (!definedVars.has(m[1])) {
        errors.push(`Undefined design token var(${m[1]}) referenced in ${rel}`);
      }
    }
    if (!HEX_EXCEPTIONS.has(rel)) {
      const hexMatch = content.match(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8}|[0-9a-fA-F]{3})\b/);
      if (hexMatch) {
        errors.push(`Hardcoded hex color "${hexMatch[0]}" prohibited outside tokens in ${rel}`);
      }
    }
    if (!rel.startsWith('frontend/src/components/ui/')) {
      if (!RAW_BUTTON_ALLOW.has(rel) && /<button\b/.test(content)) {
        errors.push(`Raw <button> prohibited in ${rel}; reuse centralized Button/LinkButton.`);
      }
      if (!RAW_FIELD_ALLOW.has(rel) && /<(?:input|select|textarea)\b/.test(content)) {
        errors.push(
          `Raw form element prohibited in ${rel}; reuse FormField/SelectField/TextareaField.`,
        );
      }
    }
    for (const m of content.matchAll(/className="([^"]+)"/g)) {
      const tokens = m[1].trim().split(/\s+/);
      if (tokens.some((tok) => /(?:^|:)![a-z]/.test(tok))) {
        errors.push(`Arbitrary !important Tailwind override prohibited in ${rel}`);
      }
      checkClassConflicts(tokens, rel, errors);
    }
  }
  return errors;
}
