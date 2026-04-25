// src/reactor/__tests__/scenario.test.ts
// SCENARIO->INPUT->EXPECTED: Scenario module loads without errors

import { describe, expect, it } from 'vitest';
import * as scenario from '../Scenario.js';

describe('Scenario module', () => {
  it('loads', () => {
    expect(scenario).toBeDefined();
  });
});

describe('Scenario sanitization', () => {
  it('does not reference domain-specific identifiers', async () => {
    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const { dirname, join } = await import('node:path');
    const here = dirname(fileURLToPath(import.meta.url));
    const src = await readFile(join(here, '..', 'Scenario.ts'), 'utf8');
    expect(src.toLowerCase()).not.toContain('proptech');
    expect(src.toLowerCase()).not.toContain('batdongsan');
    expect(src.toLowerCase()).not.toContain('nhatot');
    expect(src.toLowerCase()).not.toContain('oilgas');
  });
});
