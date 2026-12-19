import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { markdownExtractTool } from '../examples/mcp-tool-shape';

describe('markdownExtractTool (MCP shape)', () => {
  it('returns JSON text content for links mode', () => {
    const result = markdownExtractTool({
      markdown: '[a](https://ex.com)',
      mode: 'links',
    });
    expect(result.content[0].type).toBe('text');
    expect(JSON.parse(result.content[0].text)).toEqual([
      { text: 'a', url: 'https://ex.com' },
    ]);
  });

  it('defaults to full extract', () => {
    const result = markdownExtractTool({ markdown: '# T\n' });
    const body = JSON.parse(result.content[0].text);
    expect(body.headers).toEqual([{ level: 1, text: 'T' }]);
  });
});

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const examplePath = path.join(repoRoot, 'examples', 'mcp-tool-shape.ts');

// Node 20 cannot execute .ts files directly; type stripping is on by default
// from Node 22.18 and in Node 24 (CI runs 20 / 22 / 24).
const supportsTypeStripping = Boolean(process.features.typescript);

describe('examples/mcp-tool-shape.ts run directly with node', () => {
  it.skipIf(!supportsTypeStripping)(
    'exits 0 and prints the full extract JSON',
    () => {
      // Requires the built package (turbo test depends on build in CI).
      expect(existsSync(path.join(repoRoot, 'dist', 'index.js'))).toBe(true);

      const result = spawnSync(process.execPath, [examplePath], {
        cwd: repoRoot,
        encoding: 'utf8',
      });

      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      const body = JSON.parse(result.stdout);
      expect(body.headers).toEqual([{ level: 1, text: 'Hello' }]);
      expect(body.links).toEqual([{ text: 'site', url: 'https://example.com' }]);
      expect(body.images).toEqual([]);
    },
  );
});
