// src/reactor/__tests__/capability-mapper.test.ts
// SCENARIO->INPUT->EXPECTED
// scenario: CapabilityMapper.ts source contains no domain-specific identifiers
// input:    grep CapabilityMapper.ts source
// expected: no 'PropTech' (case-insensitive), 'batdongsan', 'nhatot', 'oilgas' substring

import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));

describe('CapabilityMapper sanitization', () => {
  it('does not reference PropTech', async () => {
    // INPUT
    const src = await readFile(join(here, '..', 'CapabilityMapper.ts'), 'utf8');
    // EXPECTED
    expect(src.toLowerCase()).not.toContain('proptech');
    expect(src).not.toContain('batdongsan');
    expect(src).not.toContain('nhatot');
    expect(src.toLowerCase()).not.toContain('oilgas');
  });
});
