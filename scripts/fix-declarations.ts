// tsc rewrites the '.ts' extensions of relative imports to '.js' in the JavaScript it emits, but
// not in the declaration files. This rewrites them there too, so that every TypeScript module
// resolution mode finds the declarations of the package.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

function declarationFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return declarationFiles(path);
    return entry.name.endsWith('.d.ts') ? [path] : [];
  });
}

const relativeTsImport = /(from\s+|import\(\s*)(['"])(\.{1,2}\/[^'"]*?)\.ts\2/g;
let changed = 0;
for (const file of declarationFiles(process.argv[2] ?? 'dist')) {
  const code = readFileSync(file, 'utf8');
  const fixed = code.replace(relativeTsImport, '$1$2$3.js$2');
  if (fixed !== code) {
    writeFileSync(file, fixed);
    changed++;
  }
}
console.log(`fix-declarations: rewrote .ts imports in ${changed} declaration files`);
