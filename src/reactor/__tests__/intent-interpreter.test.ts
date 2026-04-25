// src/reactor/__tests__/intent-interpreter.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

describe('IntentInterpreter sanitization', () => {
  it('does not default to proptech', async () => {
    // INPUT
    const src = await readFile(join(here, '..', 'IntentInterpreter.ts'), 'utf8');
    // EXPECTED
    expect(src.toLowerCase()).not.toContain('proptech');
    expect(src.toLowerCase()).not.toContain('batdongsan');
    expect(src.toLowerCase()).not.toContain('nhatot');
  });
});
