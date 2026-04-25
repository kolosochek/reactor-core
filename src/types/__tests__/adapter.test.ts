// src/types/__tests__/adapter.test.ts
// SCENARIO->INPUT->EXPECTED
// scenario: minimal Adapter object compiles and matches the interface
// input:    Adapter with one tool, one activity, no domain, no plans
// expected: object literal type-checks; .tools[0].name accessible

import { describe, expect, it } from 'vitest';
import type { Adapter } from '../index.js';

describe('Adapter type', () => {
  it('accepts a minimal adapter shape', () => {
    // INPUT
    const a: Adapter = {
      name: 'test',
      version: '0.0.1',
      tools: [{
        name: 'echo',
        description: 'echoes input',
        category: 'processing',
      }],
      activities: {
        echo: async (input) => input,
      },
    };
    // EXPECTED
    expect(a.name).toBe('test');
    expect(a.tools[0]?.name).toBe('echo');
  });
});
