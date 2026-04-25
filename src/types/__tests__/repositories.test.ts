// src/types/__tests__/repositories.test.ts
// SCENARIO->INPUT->EXPECTED
// scenario: a stub repository conforms to LessonsRepository contract
// input:    object with list/upsert/remove methods
// expected: typeof matches the interface; methods are async

import { describe, expect, it } from 'vitest';
import type { LessonsRepository } from '../index.js';

describe('LessonsRepository interface', () => {
  it('accepts a minimal stub', async () => {
    // INPUT
    const stub: LessonsRepository = {
      list: async () => [],
      upsert: async () => {},
      remove: async () => {},
    };
    // EXPECTED
    expect(await stub.list({})).toEqual([]);
    await expect(stub.upsert({
      id: 'l1',
      topic: 't',
      description: 'c',
      createdAt: new Date().toISOString(),
    })).resolves.toBeUndefined();
  });
});
