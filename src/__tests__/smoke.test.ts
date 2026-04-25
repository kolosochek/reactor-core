// src/__tests__/smoke.test.ts
// SCENARIO->INPUT->EXPECTED
// scenario: package is importable and exposes a non-empty public surface
// input:    `import * from '../index.js'`
// expected: import succeeds, named export count > 0

import { describe, expect, it } from 'vitest';
import * as mod from '../index.js';

describe('package smoke', () => {
  it('exports an importable module with a non-empty surface', () => {
    // INPUT: imported module
    // EXPECTED: object with named exports populated by T27
    expect(mod).toBeDefined();
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});

import * as types from '../types/index.js';

describe('types barrel', () => {
  it('exports message and idea types', () => {
    expect(types.isInputMessage).toBeTypeOf('function');
    expect(types.isMetaMessage).toBeTypeOf('function');
  });
});
