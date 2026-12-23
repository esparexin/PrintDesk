import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { collectUiGovernanceErrors } from '../lib/uiGovernance.mjs';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('PR 5 static UI token and primitive governance checks', () => {
  it('flags undefined tokens, hardcoded hex colors, raw UI elements, and conflicting classes', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-ui-gov-'));
    tempDirs.push(root);
    const cssDir = path.join(root, 'frontend/src/app');
    const compDir = path.join(root, 'frontend/src/components/sample');
    fs.mkdirSync(cssDir, { recursive: true });
    fs.mkdirSync(compDir, { recursive: true });
    fs.writeFileSync(path.join(cssDir, 'globals.css'), ':root { --color-surface: #ffffff; }\n');

    const badComp = path.join(compDir, 'BadWidget.tsx');
    fs.writeFileSync(
      badComp,
      [
        'export function BadWidget() {',
        '  return (',
        '    <div className="flex hidden !px-2 text-[var(--color-missing)]">',
        '      <span style={{ color: "#123456" }}>x</span>',
        '      <button type="button">Raw</button>',
        '      <input type="text" />',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    );

    const apiDir = path.join(root, 'frontend/src/lib/api');
    fs.mkdirSync(apiDir, { recursive: true });
    const badApi = path.join(apiDir, 'badApi.ts');
    fs.writeFileSync(badApi, 'export const getBad = () => apiRequest<unknown>("/api/v1/x");\n');

    const errors = collectUiGovernanceErrors(root, [badComp, badApi]);
    expect(errors.some((e) => e.includes('--color-missing'))).toBe(true);
    expect(errors.some((e) => e.includes('#123456'))).toBe(true);
    expect(errors.some((e) => e.includes('Raw <button>'))).toBe(true);
    expect(errors.some((e) => e.includes('Raw form element'))).toBe(true);
    expect(errors.some((e) => e.includes('Conflicting display utilities'))).toBe(true);
    expect(errors.some((e) => e.includes('!important Tailwind override'))).toBe(true);
    expect(errors.some((e) => e.includes('without responseSchema'))).toBe(true);
  });

  it('passes cleanly on real repository UI files', () => {
    const repoRoot = process.cwd();
    const panelFile = path.join(repoRoot, 'frontend/src/components/ui/Panel.tsx');
    expect(collectUiGovernanceErrors(repoRoot, [panelFile])).toEqual([]);
  });
});
