// src/reactor/__tests__/idea-immutability.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import { Reactor } from '../Reactor.js';
import type {
  Adapter,
  DataMessage,
  Idea,
  LLMProvider,
  PlanMessage,
} from '../../types/index.js';

const stubLLM: LLMProvider = {
  name: 'stub',
  async complete() {
    return { content: '', model: 'stub' };
  },
};

const noopAdapter: Adapter = {
  name: 'noop',
  version: '0.0.1',
  tools: [{ name: 'noop', description: 'no-op', category: 'processing' }],
  activities: { noop: async () => ({ ok: true }) },
};

const arithAdapter: Adapter = {
  name: 'arith',
  version: '0.0.1',
  tools: [
    { name: 'add', description: 'a+b', category: 'processing' },
    { name: 'double', description: 'x*2', category: 'processing' },
  ],
  activities: {
    add: async (input) => {
      const { a, b } = input as { a: number; b: number };
      return { result: a + b };
    },
    double: async (input) => {
      const { x } = input as { x: number };
      return { result: x * 2 };
    },
  },
};

describe('Idea immutability', () => {
  it('does not mutate input Idea in direct mode', async () => {
    // SCENARIO: execute() may not modify caller-owned Idea
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    r.use(noopAdapter);
    const dataMsg: DataMessage = { type: 'data', data: {}, _call: { _tool: 'noop' } };
    const idea: Idea = {
      schema: { type: 'object' },
      context: [dataMsg],
      solution: null,
    };
    const snapshot = JSON.parse(JSON.stringify(idea)) as Idea;
    // EXPECTED
    await r.execute(idea);
    expect(idea).toEqual(snapshot);
    expect(idea.solution).toBeNull();
  });

  it('does not mutate input Idea in batch mode (with †state refs)', async () => {
    // SCENARIO: batch executor must not write into caller's plan calls
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    r.use(arithAdapter);
    const planMsg: PlanMessage = {
      type: 'plan',
      plan: {
        title: 'add-then-double',
        description: 'sequential',
        reasoning: 'two steps',
        calls: [
          { _tool: 'add', _outputPath: '†state.sum', a: 2, b: 3 },
          { _tool: 'double', _outputPath: '†state.twice', x: '†state.sum.result' },
        ],
      },
    };
    const idea: Idea = {
      schema: { type: 'object' },
      context: [planMsg],
      solution: null,
    };
    const snapshot = JSON.parse(JSON.stringify(idea)) as Idea;
    // EXPECTED
    await r.execute(idea);
    expect(idea).toEqual(snapshot);
    expect(idea.solution).toBeNull();
  });
});
