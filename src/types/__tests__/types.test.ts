// src/types/__tests__/types.test.ts
// SCENARIO->INPUT->EXPECTED
// scenario: construct a minimal Idea and verify type guards
// input:    Idea object with one InputMessage in context
// expected: isInputMessage returns true; extractInput returns inputMsg.input value; idea.solution is null pre-execution

import { describe, expect, it } from 'vitest';
import type { Idea, InputMessage } from '../index.js';
import { isInputMessage, extractInput } from '../index.js';

describe('Idea + Message types', () => {
  it('constructs a minimal Idea with InputMessage and identifies it', () => {
    // INPUT
    const inputMsg: InputMessage = {
      type: 'input',
      input: 'find apartments in Da Nang under $500',
      schema: { type: 'string' },
    };
    const idea: Idea = {
      schema: { oneOf: [] },
      context: [inputMsg],
      solution: null,
    };
    // EXPECTED
    const firstMsg = idea.context[0] as (typeof idea.context)[number];
    expect(firstMsg).toBeDefined();
    expect(isInputMessage(firstMsg)).toBe(true);
    // NOTE: extractInput returns inputMsg.input (the raw value), not the full InputMessage
    expect(extractInput(idea.context)).toEqual(inputMsg.input);
    expect(idea.solution).toBeNull();
  });
});
