// src/types/__tests__/types.test.ts
// SCENARIO->INPUT->EXPECTED
// scenario: construct a minimal Idea and verify type guards
// input:    Idea object with one InputMessage in context
// expected: isInputMessage returns true; extractInput returns inputMsg.input value; idea.solution is null pre-execution

import { describe, expect, it } from 'vitest';
import type { Idea, InputMessage, LLMProvider, DomainContext } from '../index.js';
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

describe('LLMProvider interface', () => {
  it('accepts a stub implementation', async () => {
    // SCENARIO: minimal LLMProvider stub satisfies the interface contract
    // INPUT: stub with name and complete that echoes first message content
    // EXPECTED: response content equals echoed input, model falls back to 'stub'
    const stub: LLMProvider = {
      name: 'stub',
      complete: async (req) => ({
        content: `echo: ${req.messages[0]?.content ?? ''}`,
        model: req.model ?? 'stub',
      }),
    };
    const res = await stub.complete({ messages: [{ role: 'user', content: 'hi' }] });
    expect(res.content).toBe('echo: hi');
    expect(res.model).toBe('stub');
  });
});

describe('DomainContext type', () => {
  it('accepts a minimal domain definition', () => {
    // SCENARIO: construct a minimal DomainContext with required fields
    // INPUT: domain context for a generic 'test' domain
    // EXPECTED: shape is accepted by TypeScript; domain field equals 'test'
    //
    // ADAPTATION: DomainContext uses `domain` (not `name`) and requires
    // `description` and `constraints` fields. `type` discriminant is 'domain'.
    const dom: DomainContext = {
      type: 'domain',
      domain: 'test',
      description: 'a test domain',
      entities: [],
      actions: [],
      constraints: {},
    };
    expect(dom.domain).toBe('test');
  });
});
