import fs from 'node:fs';
import path from 'node:path';
import { loadGovernanceConfig, walkMatchingFiles } from './lib/governance.mjs';

const rootDir = process.cwd();
const config = loadGovernanceConfig(rootDir);

const errors = [];
const excludedDirs = new Set(config.excludedDirs);
const isCodeFile = (name) => /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(name);

function extractImports(content) {
  const imports = [];
  const staticRegex = /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  const dynamicRegex = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const regex of [staticRegex, dynamicRegex]) {
    let match;
    while ((match = regex.exec(content)) !== null) {
      if (match[1]) imports.push(match[1]);
    }
  }
  return imports;
}

const allowedContractImports = new Set(config.contractsAllowedExternalImports);
const contractsFiles = walkMatchingFiles(
  path.join(rootDir, 'packages/contracts/src'),
  excludedDirs,
  isCodeFile,
);

for (const file of contractsFiles) {
  const rel = path.relative(rootDir, file);
  const content = fs.readFileSync(file, 'utf8');
  const isTest = rel.includes('__tests__') || /\.(test|spec)\./.test(rel);
  for (const spec of extractImports(content)) {
    if (spec.startsWith('./') || spec.startsWith('../')) continue;
    const pkg = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
    if (isTest && pkg === 'vitest') continue;
    if (!allowedContractImports.has(pkg)) {
      errors.push(`packages/contracts forbidden import "${spec}" in ${rel}`);
    }
  }
}

const duplicateContractPattern =
  /\bexport\s+(?:const|type|interface|enum)\s+(ORDER_STATUSES|OrderStatus|LAYOUT_PRINT_STATUSES|LayoutPrintStatus|ApiError|PaginationQuery|HealthResponse|DEFAULT_FILE_EXPIRY_HOURS)\b/;

for (const workspace of config.appWorkspaces) {
  const pkgJsonPath = path.join(rootDir, workspace, 'package.json');
  const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
  if (!pkgJson.dependencies || !pkgJson.dependencies['@printdesk/contracts']) {
    errors.push(`${workspace}/package.json must depend on @printdesk/contracts`);
  }

  const forbiddenWorkspaceNames = config.appWorkspaces
    .filter((other) => other !== workspace)
    .map((other) => `@printdesk/${other}`);

  for (const file of walkMatchingFiles(path.join(rootDir, workspace), excludedDirs, isCodeFile)) {
    const rel = path.relative(rootDir, file);
    const content = fs.readFileSync(file, 'utf8');
    for (const spec of extractImports(content)) {
      if (forbiddenWorkspaceNames.some((name) => spec === name || spec.startsWith(`${name}/`))) {
        errors.push(`Cross-workspace import "${spec}" forbidden in ${rel}`);
      }
      if (
        spec.startsWith('..') &&
        config.appWorkspaces.some((w) => w !== workspace && spec.includes(`/${w}`))
      ) {
        errors.push(`Relative cross-workspace import "${spec}" forbidden in ${rel}`);
      }
    }
    if (duplicateContractPattern.test(content)) {
      errors.push(`Duplicate shared contract definition detected in ${rel}`);
    }
  }
}

if (errors.length > 0) {
  console.error('SSOT and boundary violations detected:');
  for (const err of errors) console.error(`- ${err}`);
  process.exit(1);
}

console.log('SSOT and workspace dependency boundaries verified.');
