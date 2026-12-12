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

function normalizePkgName(spec) {
  return spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
}

function checkPackageBoundaries(dirRel, allowedExternal, label) {
  const allowed = new Set(allowedExternal);
  for (const file of walkMatchingFiles(path.join(rootDir, dirRel), excludedDirs, isCodeFile)) {
    const rel = path.relative(rootDir, file);
    const content = fs.readFileSync(file, 'utf8');
    const isTest = rel.includes('__tests__') || /\.(test|spec)\./.test(rel);
    for (const spec of extractImports(content)) {
      if (spec.startsWith('./') || spec.startsWith('../')) {
        if (
          spec.includes('/server-core') ||
          spec.includes('/frontend') ||
          spec.includes('/backend')
        ) {
          errors.push(`${label} forbidden relative import "${spec}" in ${rel}`);
        }
        continue;
      }
      const pkg = normalizePkgName(spec);
      if (isTest && pkg === 'vitest') continue;
      if (label === 'packages/server-core' && spec.startsWith('node:')) continue;
      if (!allowed.has(pkg)) {
        errors.push(`${label} forbidden import "${spec}" in ${rel}`);
      }
    }
  }
}

checkPackageBoundaries(
  'packages/contracts/src',
  config.contractsAllowedExternalImports,
  'packages/contracts',
);
checkPackageBoundaries(
  'packages/server-core/src',
  config.serverCoreAllowedExternalImports,
  'packages/server-core',
);

const duplicateContractPattern =
  /\bexport\s+(?:const|type|interface|enum)\s+(ORDER_STATUSES|OrderStatus|LAYOUT_PRINT_STATUSES|LayoutPrintStatus|ApiError|PaginationQuery|HealthResponse|ReadinessResponse|DEFAULT_FILE_EXPIRY_HOURS)\b/;

for (const workspace of config.appWorkspaces) {
  const pkgJsonPath = path.join(rootDir, workspace, 'package.json');
  const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
  if (!pkgJson.dependencies || !pkgJson.dependencies['@printdesk/contracts']) {
    errors.push(`${workspace}/package.json must depend on @printdesk/contracts`);
  }
  if (workspace === 'frontend' && pkgJson.dependencies?.['@printdesk/server-core']) {
    errors.push('frontend/package.json must never depend on @printdesk/server-core');
  }
  if (
    (workspace === 'backend' || workspace === 'worker') &&
    !pkgJson.dependencies?.['@printdesk/server-core']
  ) {
    errors.push(`${workspace}/package.json must depend on @printdesk/server-core`);
  }

  const forbiddenWorkspaceNames = config.appWorkspaces
    .filter((other) => other !== workspace)
    .map((other) => `@printdesk/${other}`);
  if (workspace === 'frontend') {
    forbiddenWorkspaceNames.push('@printdesk/server-core');
  }

  for (const file of walkMatchingFiles(path.join(rootDir, workspace), excludedDirs, isCodeFile)) {
    const rel = path.relative(rootDir, file);
    const content = fs.readFileSync(file, 'utf8');
    for (const spec of extractImports(content)) {
      if (forbiddenWorkspaceNames.some((name) => spec === name || spec.startsWith(`${name}/`))) {
        errors.push(`Forbidden workspace import "${spec}" in ${rel}`);
      }
      if (
        spec.startsWith('..') &&
        (config.appWorkspaces.some((w) => w !== workspace && spec.includes(`/${w}`)) ||
          (workspace === 'frontend' && spec.includes('server-core')))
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
