import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

// Checks the layering of docs/ARCHITECTURE.md on the imports of every source file.

const SRC = resolve(import.meta.dir, '../src');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

/** The source files a file imports, as paths relative to src with / separators. */
function importsOf(file: string): string[] {
  const code = readFileSync(file, 'utf8');
  const specifiers = [...code.matchAll(/(?:import|export)[^'"]*?from\s+'([^']+)'/g)].map(
    (match) => match[1] as string,
  );
  return specifiers
    .filter((specifier) => specifier.startsWith('.'))
    .map((specifier) => relative(SRC, resolve(dirname(file), specifier)).replaceAll('\\', '/'));
}

/** The layer of a source file: core, shared, domain:<name>, clients, fs or root. */
function layerOf(path: string): string {
  const [top, second] = path.split('/');
  if (top === 'domains') return `domain:${second}`;
  if (top === 'core' || top === 'shared' || top === 'clients' || top === 'fs') return top;
  return path === 'version.ts' ? 'core' : 'root';
}

/** Whether a file of the layer may import a file of the target layer. */
function allowed(layer: string, target: string, targetPath: string): boolean {
  if (layer === target) return true;
  switch (layer) {
    case 'core':
      return false;
    case 'shared':
      return target === 'core';
    case 'clients':
      return target !== 'fs' && target !== 'root';
    case 'fs':
      return targetPath === 'index.ts';
    case 'root':
      return true;
    default: // a domain
      return target === 'core' || target === 'shared';
  }
}

const violations = sourceFiles(SRC).flatMap((file) => {
  const path = relative(SRC, file).replaceAll('\\', '/');
  const layer = layerOf(path);
  return importsOf(file)
    .filter((target) => !allowed(layer, layerOf(target), target))
    .map((target) => `${path} (${layer}) imports ${target} (${layerOf(target)})`);
});

describe('architecture', () => {
  it('finds the source files and their imports', () => {
    expect(sourceFiles(SRC).length).toBeGreaterThan(30);
    expect(importsOf(join(SRC, 'clients/deepl-client.ts'))).toContain('core/http-client.ts');
  });

  it('keeps the layers of docs/ARCHITECTURE.md', () => {
    expect(violations).toEqual([]);
  });

  it('detects a violation', () => {
    expect(allowed('core', 'domain:translate', 'domains/translate/types.ts')).toBe(false);
    expect(allowed('domain:write', 'domain:translate', 'domains/translate/types.ts')).toBe(false);
    expect(allowed('fs', 'clients', 'clients/deepl-client.ts')).toBe(false);
  });
});
