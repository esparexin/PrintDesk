import fs from 'node:fs';
import path from 'node:path';
import { loadGovernanceConfig, walkMatchingFiles } from './lib/governance.mjs';

const rootDir = process.cwd();
const config = loadGovernanceConfig(rootDir);

const excludedDirs = new Set(config.excludedDirs);
const sourceExts = new Set(config.sourceExtensions);
const errors = [];

const suppressionTokens = [
  'eslint-' + 'disable',
  '@ts-' + 'ignore',
  '@ts-' + 'nocheck',
  '@ts-' + 'expect-error',
];
const placeholderRegex = new RegExp(`\\b(${['TO' + 'DO', 'FIX' + 'ME', 'X' + 'XX'].join('|')})\\b`);
const consoleLogToken = 'console.' + 'log(';
const credentialPatterns = [
  /mongodb(?:\+srv)?:\/\/[^/\s'"]+:[^@\s'"]+@/i,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /gh[pousr]_[A-Za-z0-9_]{20,}/,
  /AKIA[0-9A-Z]{16}/,
];

const files = walkMatchingFiles(rootDir, excludedDirs, () => true);

for (const fullPath of files) {
  const rel = path.relative(rootDir, fullPath).split(path.sep).join('/');
  const base = path.basename(rel);
  if (base === '.env' || (base.startsWith('.env.') && base !== '.env.example')) {
    errors.push(`Committed or local environment secret file not allowed: ${rel}`);
    continue;
  }

  if (base === 'package-lock.json' || !sourceExts.has(path.extname(rel))) {
    continue;
  }

  const content = fs.readFileSync(fullPath, 'utf8');
  if (content.trim().length === 0) {
    errors.push(`Empty source file prohibited: ${rel}`);
  }

  if (rel !== 'scripts/check-hygiene.mjs') {
    for (const token of suppressionTokens) {
      if (content.includes(token)) {
        errors.push(`Quality check suppression "${token}" prohibited in ${rel}`);
      }
    }
    if (placeholderRegex.test(content)) {
      errors.push(`Placeholder marker prohibited in ${rel}`);
    }
    if (
      /^(?:frontend|backend|worker|packages)\/.*\/src\//.test(rel) &&
      !rel.includes('__tests__') &&
      content.includes(consoleLogToken)
    ) {
      errors.push(`Production console log prohibited in ${rel}`);
    }
    for (const regex of credentialPatterns) {
      if (regex.test(content)) {
        errors.push(`Potential hardcoded credential pattern detected in ${rel}`);
      }
    }
  }
}

if (errors.length > 0) {
  console.error('Repository hygiene violations detected:');
  for (const err of errors) console.error(`- ${err}`);
  process.exit(1);
}

console.log('Repository hygiene checks passed.');
