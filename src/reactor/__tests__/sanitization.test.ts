// src/reactor/__tests__/sanitization.test.ts
// SCENARIO->INPUT->EXPECTED: no domain leakage in core sources

import { describe, expect, it } from 'vitest';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const reactorDir = join(here, '..');

const FORBIDDEN = ['proptech', 'batdongsan', 'nhatot', 'oilgas', 'danang', 'nhatrang'];

describe('Domain sanitization', () => {
  it('no production source contains domain-specific identifiers', async () => {
    // SCENARIO: walk src/reactor/*.ts (excluding __tests__)
    // INPUT
    const files = await readdir(reactorDir);
    const sources = files.filter((f) => f.endsWith('.ts'));
    // EXPECTED
    for (const f of sources) {
      const content = (await readFile(join(reactorDir, f), 'utf8')).toLowerCase();
      for (const term of FORBIDDEN) {
        expect(content, `${f} contains forbidden term "${term}"`).not.toContain(term);
      }
    }
  });
});
