#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONFIG_PATH="${ROOT_DIR}/scripts/governance.config.json"

if [[ ! -f "${CONFIG_PATH}" ]]; then
  echo "ERROR: Missing centralized governance config at ${CONFIG_PATH}" >&2
  exit 1
fi

node --input-type=module - "${ROOT_DIR}" "${CONFIG_PATH}" <<'NODE'
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const [rootDir, configPath] = process.argv.slice(2);
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
const budgets = config.lineBudgets;
const excludedDirs = new Set(config.excludedDirs);
const excludedFiles = new Set(config.excludedFiles);
const sourceExts = new Set(config.sourceExtensions);

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (excludedDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, out);
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, full).split(path.sep).join('/');
      if (excludedFiles.has(path.basename(rel))) continue;
      if (sourceExts.has(path.extname(rel))) out.push(rel);
    }
  }
  return out;
}

function classify(relPath) {
  const base = path.basename(relPath);
  const ext = path.extname(relPath);
  if (
    /^frontend\/(?:src\/)?app\/.*(?:^|\/)(?:page|layout|loading|error|not-found|template|default|global-error)\.(?:ts|tsx|js|jsx)$/.test(
      relPath,
    )
  ) {
    return { category: 'Page Shell', limit: budgets.pageShell };
  }
  if (
    /^(?:frontend|packages)\/.*(?:\/hooks\/.*|\/use[A-Z0-9_-][^/]*)\.(?:ts|tsx|js|jsx)$/.test(
      relPath,
    )
  ) {
    return { category: 'Custom Hook', limit: budgets.customHook };
  }
  if (
    /^frontend\/.*\.(?:tsx|jsx)$/.test(relPath) &&
    !/\.(?:test|spec)\.(?:tsx|jsx)$/.test(base)
  ) {
    return { category: 'UI Component', limit: budgets.uiComponent };
  }
  if (
    /^backend\/src\/(?:(?:routes|controllers|handlers|middleware)\/.*|.*\.(?:route|routes|controller|handler|middleware)\.(?:ts|js|mts|mjs))$/.test(
      relPath,
    )
  ) {
    return { category: 'Backend Handler', limit: budgets.backendHandler };
  }
  if (sourceExts.has(ext)) {
    return { category: 'Other Source', limit: budgets.otherSource };
  }
  return null;
}

function countLines(filePath) {
  const raw = fs.readFileSync(path.join(rootDir, filePath), 'utf8');
  if (raw.length === 0) return 0;
  const lines = raw.split('\n');
  return raw.endsWith('\n') ? lines.length - 1 : lines.length;
}

const files = walkFiles(rootDir).sort();
const violations = [];

for (const relPath of files) {
  const info = classify(relPath);
  if (!info) continue;
  const actual = countLines(relPath);
  if (actual > info.limit) {
    violations.push({ relPath, ...info, actual });
  }
}

try {
  const diffStatus = execFileSync(
    'git',
    ['-C', rootDir, 'status', '--porcelain'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  ).trim();
  if (diffStatus) {
    console.log(`Line-budget scan inspected ${files.length} source files (including local changes).`);
  } else {
    console.log(`Line-budget scan inspected ${files.length} source files.`);
  }
} catch {
  console.log(`Line-budget scan inspected ${files.length} source files.`);
}

if (violations.length > 0) {
  console.error('\nLine-budget violations detected (Zero-Baseline Permanent Lock):');
  for (const v of violations) {
    console.error(`- ${v.relPath} | ${v.category} | ${v.actual} lines (max ${v.limit})`);
  }
  process.exit(1);
}

console.log('All applicable source files satisfy mandatory line budgets.');
NODE
