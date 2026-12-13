import fs from 'node:fs';
import { danger, fail, schedule, warn } from 'danger';

interface GovernanceConfig {
  protectedGovernancePaths: string[];
}

const config = JSON.parse(
  fs.readFileSync('scripts/governance.config.json', 'utf8'),
) as GovernanceConfig;

const pr = danger.github.pr;
const conventionalTitleRegex =
  /^(feat|fix|chore|docs|refactor|test|ci|build|perf|style|revert)(\([a-z0-9-]+\))?!?: .+/;

if (!conventionalTitleRegex.test(pr.title)) {
  fail(
    'PR title must follow Conventional Commits (e.g., `chore: initialize centralized project foundation and governance`).',
  );
}

const body = (pr.body ?? '').trim();
if (body.length < 20) {
  fail('PR description must clearly explain objective, scope, and verification.');
}

const requiredSections = ['## Objective', '## Scope', '## Verification'];
for (const section of requiredSections) {
  if (!body.includes(section)) {
    fail(`PR description is missing required section: ${section}`);
  }
}

const changedFiles = [...danger.git.created_files, ...danger.git.modified_files];
const touchedPackageJson = changedFiles.filter((file) => file.endsWith('package.json'));
const touchedLockfile = changedFiles.includes('package-lock.json');

async function hasDependencyChange(file: string): Promise<boolean> {
  const diff = await danger.git.diffForFile(file);
  if (!diff) return false;
  return /"(?:dependencies|devDependencies|peerDependencies|workspaces)"/.test(diff.diff);
}

schedule(async () => {
  let depChanged = false;
  for (const pkgFile of touchedPackageJson) {
    if (await hasDependencyChange(pkgFile)) {
      depChanged = true;
      break;
    }
  }

  if (depChanged && !touchedLockfile) {
    fail(
      'Dependency or workspace configuration changed in `package.json` without updating `package-lock.json`.',
    );
  }
  if (touchedLockfile && touchedPackageJson.length === 0) {
    fail('`package-lock.json` changed without a corresponding `package.json` update.');
  }
});

const touchedGovernance = changedFiles.filter((file) =>
  config.protectedGovernancePaths.some((protectedPath) =>
    protectedPath.endsWith('/') ? file.startsWith(protectedPath) : file === protectedPath,
  ),
);

if (touchedGovernance.length > 0 && !/governance|foundation|ci|architecture/i.test(body)) {
  fail(
    `Protected governance files modified (${touchedGovernance.join(', ')}) without governance justification in the PR description.`,
  );
}

const touchedSrc = changedFiles.filter(
  (file) => /\/src\//.test(file) && !file.includes('__tests__'),
);
const touchedTests = changedFiles.filter(
  (file) => file.includes('__tests__') || /\.(test|spec)\.(ts|tsx)$/.test(file),
);
const touchedUiPrimitivesOrTokens = changedFiles.some(
  (file) =>
    file === 'frontend/src/app/globals.css' || file.startsWith('frontend/src/components/ui/'),
);

if (touchedSrc.length > 0 && touchedTests.length === 0) {
  warn('Source files were modified without accompanying test changes.');
}
if (touchedUiPrimitivesOrTokens && !/(playwright|axe|viewport|screenshot|browser)/i.test(body)) {
  warn('Shared UI tokens or primitives changed; include viewport/browser verification evidence.');
}

const newPackageFiles = danger.git.created_files.filter((file) =>
  /^packages\/[^/]+\/package\.json$/.test(file),
);
if (newPackageFiles.length > 0 && !changedFiles.includes('ARCHITECTURE.md')) {
  fail('New package workspace added without updating `ARCHITECTURE.md`.');
}

const totalChanges = (pr.additions ?? 0) + (pr.deletions ?? 0);
if (totalChanges > 2500) {
  warn(`Large PR diff (${totalChanges} changed lines). Confirm changes remain single-purpose.`);
}
