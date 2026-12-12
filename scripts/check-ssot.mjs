import fs from 'node:fs';
import path from 'node:path';
import { loadGovernanceConfig, walkMatchingFiles } from './lib/governance.mjs';

const rootDir = process.cwd();
const config = loadGovernanceConfig(rootDir);

const errors = [];
const excludedDirs = new Set(config.excludedDirs);
const knownPurePackages = new Set(config.purePackages ?? []);
const envAllowedFiles = new Set(config.envAccessAllowedFiles ?? []);
const isCodeFile = (name) => /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/.test(name);
const isTestRel = (rel) => rel.includes('__tests__') || /\.(test|spec)\./.test(rel);

function extractImports(content) {
  const imports = [];
  const patterns = [
    /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const regex of patterns) {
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

function matchesRule(spec, rule) {
  if (rule.endsWith('/*')) {
    return spec === rule.slice(0, -2) || spec.startsWith(rule.slice(0, -1));
  }
  if (rule.endsWith(':*')) {
    return spec.startsWith(rule.slice(0, -1));
  }
  const pkg = normalizePkgName(spec);
  return spec === rule || spec.startsWith(`${rule}/`) || pkg === rule;
}

function stripComments(content) {
  return content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

function collectContractSymbols() {
  const symbols = new Set();
  const exportRegex =
    /\bexport\s+(?:async\s+)?(?:const|let|var|function|type|interface|enum|class)\s+([A-Za-z_][A-Za-z0-9_]*)\b/g;
  const contractsDir = path.join(rootDir, 'packages/contracts/src');
  for (const file of walkMatchingFiles(contractsDir, excludedDirs, isCodeFile)) {
    const rel = path.relative(rootDir, file).split(path.sep).join('/');
    if (isTestRel(rel) || rel === 'packages/contracts/src/index.ts') continue;
    const stripped = stripComments(fs.readFileSync(file, 'utf8'));
    let match;
    while ((match = exportRegex.exec(stripped)) !== null) {
      if (match[1]) symbols.add(match[1]);
    }
  }
  if (symbols.size === 0) {
    errors.push('packages/contracts/src exported 0 symbols; SSOT contract extraction failed');
  }
  return symbols;
}

const contractSymbols = collectContractSymbols();

function checkDuplicateContracts(rel, strippedContent) {
  if (isTestRel(rel)) return;
  const exportRegex =
    /\bexport\s+(?:async\s+)?(?:const|let|var|function|type|interface|enum|class)\s+([A-Za-z_][A-Za-z0-9_]*)\b/g;
  let match;
  while ((match = exportRegex.exec(strippedContent)) !== null) {
    const symbol = match[1];
    if (symbol && contractSymbols.has(symbol)) {
      errors.push(`Duplicate shared contract definition "${symbol}" detected in ${rel}`);
    }
  }
}

function checkEnvAccess(rel, strippedContent) {
  if (isTestRel(rel) || envAllowedFiles.has(rel)) return;
  const isSrc = /^(?:packages\/[^/]+\/src|frontend\/src|backend\/src|worker\/src)\//.test(rel);
  if (isSrc && /\bprocess\.env\b/.test(strippedContent)) {
    errors.push(`Direct process.env access prohibited outside centralized env module in ${rel}`);
  }
}

function checkRelativeBoundary(rel, spec, ownScope) {
  if (!spec.startsWith('./') && !spec.startsWith('../')) return;
  const ownRootRel =
    ownScope === 'contracts' || ownScope === 'server-core' || knownPurePackages.has(ownScope)
      ? `packages/${ownScope}`
      : ownScope;
  const ownRootAbs = path.resolve(rootDir, ownRootRel);
  const resolvedTarget = path.resolve(path.dirname(path.join(rootDir, rel)), spec);
  if (resolvedTarget !== ownRootAbs && !resolvedTarget.startsWith(`${ownRootAbs}${path.sep}`)) {
    errors.push(`Forbidden relative cross-workspace import "${spec}" in ${rel}`);
  }
}

function checkPackageBoundaries(dirRel, allowedExternal, forbiddenRules, label, scopeName) {
  const allowed = allowedExternal ? new Set(allowedExternal) : null;
  for (const file of walkMatchingFiles(path.join(rootDir, dirRel), excludedDirs, isCodeFile)) {
    const rel = path.relative(rootDir, file).split(path.sep).join('/');
    const stripped = stripComments(fs.readFileSync(file, 'utf8'));
    const isTest = isTestRel(rel);
    checkEnvAccess(rel, stripped);
    if (scopeName !== 'contracts') checkDuplicateContracts(rel, stripped);

    for (const spec of extractImports(stripped)) {
      if (spec.startsWith('./') || spec.startsWith('../')) {
        checkRelativeBoundary(rel, spec, scopeName);
        continue;
      }
      const pkg = normalizePkgName(spec);
      if (isTest && pkg === 'vitest') continue;
      if (scopeName === 'server-core' && spec.startsWith('node:')) continue;
      if (allowed && !allowed.has(pkg)) {
        errors.push(`${label} forbidden import "${spec}" in ${rel}`);
      }
      if (forbiddenRules?.some((rule) => matchesRule(spec, rule))) {
        errors.push(`${label} forbidden import "${spec}" in ${rel}`);
      }
    }
  }
}

const packagesDir = path.join(rootDir, 'packages');
for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const pkgName = entry.name;
  if (pkgName === 'contracts') {
    checkPackageBoundaries(
      'packages/contracts/src',
      config.contractsAllowedExternalImports,
      null,
      'packages/contracts',
      'contracts',
    );
  } else if (pkgName === 'server-core') {
    checkPackageBoundaries(
      'packages/server-core/src',
      config.serverCoreAllowedExternalImports,
      null,
      'packages/server-core',
      'server-core',
    );
  } else if (knownPurePackages.has(pkgName)) {
    checkPackageBoundaries(
      `packages/${pkgName}/src`,
      null,
      config.purePackageForbiddenImports,
      `packages/${pkgName}`,
      pkgName,
    );
  } else {
    errors.push(`Undocumented or speculative package directory detected: packages/${pkgName}`);
  }
}

for (const workspace of config.appWorkspaces) {
  const pkgJsonPath = path.join(rootDir, workspace, 'package.json');
  const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));
  const deps = { ...pkgJson.dependencies, ...pkgJson.devDependencies };
  if (!pkgJson.dependencies?.['@printdesk/contracts']) {
    errors.push(`${workspace}/package.json must depend on @printdesk/contracts`);
  }
  if (workspace === 'frontend' && deps['@printdesk/server-core']) {
    errors.push('frontend/package.json must never depend on @printdesk/server-core');
  }
  if (
    (workspace === 'backend' || workspace === 'worker') &&
    !pkgJson.dependencies?.['@printdesk/server-core']
  ) {
    errors.push(`${workspace}/package.json must depend on @printdesk/server-core`);
  }

  const forbiddenDeps =
    workspace === 'frontend'
      ? config.frontendForbiddenImports
      : config.backendWorkerForbiddenImports;
  for (const depName of Object.keys(deps)) {
    if (forbiddenDeps.some((rule) => matchesRule(depName, rule))) {
      errors.push(`${workspace}/package.json forbidden dependency "${depName}"`);
    }
  }

  const forbiddenImports = [
    ...config.appWorkspaces
      .filter((other) => other !== workspace)
      .map((other) => `@printdesk/${other}`),
    ...(workspace === 'frontend' ? ['@printdesk/server-core'] : []),
    ...forbiddenDeps,
  ];

  for (const file of walkMatchingFiles(path.join(rootDir, workspace), excludedDirs, isCodeFile)) {
    const rel = path.relative(rootDir, file).split(path.sep).join('/');
    const stripped = stripComments(fs.readFileSync(file, 'utf8'));
    checkEnvAccess(rel, stripped);
    checkDuplicateContracts(rel, stripped);
    for (const spec of extractImports(stripped)) {
      checkRelativeBoundary(rel, spec, workspace);
      if (forbiddenImports.some((rule) => matchesRule(spec, rule))) {
        errors.push(`Forbidden import "${spec}" in ${rel}`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error('SSOT and boundary violations detected:');
  for (const err of errors) console.error(`- ${err}`);
  process.exit(1);
}

console.log('SSOT and workspace dependency boundaries verified.');
