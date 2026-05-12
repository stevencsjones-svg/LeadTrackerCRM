'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const includeDirs = ['.', 'src', 'scripts', 'tests'];
const ignoredNames = new Set(['node_modules', '.git', 'logs']);
const jsFiles = [];

function collectJsFiles(currentDir) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoredNames.has(entry.name)) {
        collectJsFiles(path.join(currentDir, entry.name));
      }
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.js')) {
      jsFiles.push(path.join(currentDir, entry.name));
    }
  }
}

for (const dir of includeDirs) {
  const fullPath = path.join(rootDir, dir);
  if (fs.existsSync(fullPath)) {
    collectJsFiles(fullPath);
  }
}

if (jsFiles.length === 0) {
  console.log('No JavaScript files found to lint.');
  process.exit(0);
}

for (const file of jsFiles.sort()) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

console.log(`Syntax check passed for ${jsFiles.length} file(s).`);
