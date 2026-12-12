import fs from 'node:fs';
import path from 'node:path';

export function loadGovernanceConfig(rootDir = process.cwd()) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, 'scripts/governance.config.json'), 'utf8'));
}

export function walkMatchingFiles(dir, excludedDirs, matcher, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (excludedDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkMatchingFiles(full, excludedDirs, matcher, out);
    } else if (entry.isFile() && matcher(entry.name)) {
      out.push(full);
    }
  }
  return out;
}
