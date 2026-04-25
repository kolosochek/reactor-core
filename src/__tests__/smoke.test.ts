// src/__tests__/smoke.test.ts
// SCENARIO->INPUT->EXPECTED
// scenario: package is importable and exports an empty namespace
// input:    `import * from '../index.js'`
// expected: import succeeds, named export count is 0

import { describe, expect, it } from 'vitest';
import * as mod from '../index.js';

describe('package smoke', () => {
  it('exports an importable module', () => {
    // INPUT: imported module
    // EXPECTED: object with no enumerable named exports yet
    expect(mod).toBeDefined();
    expect(Object.keys(mod)).toHaveLength(0);
  });
});

import * as types from '../types/index.js';

describe('types barrel', () => {
  it('exports message and idea types', () => {
    expect(types.isInputMessage).toBeTypeOf('function');
    expect(types.isMetaMessage).toBeTypeOf('function');
  });
});
