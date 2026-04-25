// src/reactor/__tests__/result-analyzer.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

describe('ResultAnalyzer sanitization', () => {
  it('does not reference domain-specific tool names', async () => {
    // INPUT
    const src = await readFile(join(here, '..', 'ResultAnalyzer.ts'), 'utf8');
    // EXPECTED
    expect(src.toLowerCase()).not.toContain('batdongsan');
    expect(src.toLowerCase()).not.toContain('nhatot');
    expect(src.toLowerCase()).not.toContain('proptech');
    expect(src.toLowerCase()).not.toContain('oilgas');
  });
});
