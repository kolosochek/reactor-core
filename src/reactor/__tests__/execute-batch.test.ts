// src/reactor/__tests__/execute-batch.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import { Reactor } from '../Reactor.js';
import type {
  Adapter,
  Idea,
  IdeaMeta,
  LLMProvider,
  MetaMessage,
  PlanMessage,
} from '../../types/index.js';

const stubLLM: LLMProvider = {
  name: 'stub',
  async complete() {
    return { content: '', model: 'stub' };
  },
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

const failingAdapter: Adapter = {
  name: 'failing',
  version: '0.0.1',
  tools: [{ name: 'boom', description: 'always throws', category: 'processing' }],
  activities: {
    boom: async () => {
      throw new Error('kaboom');
    },
  },
};

const planIdea = (planMsg: PlanMessage, meta?: IdeaMeta): Idea => {
  const context: Idea['context'] = meta !== undefined
    ? [{ type: 'meta', meta } as MetaMessage, planMsg]
    : [planMsg];
  return { schema: { type: 'object' }, context, solution: null };
};

describe('execute(idea) - batch mode', () => {
  it('runs independent plan calls and stores outputs by _outputPath', async () => {
    // SCENARIO: two independent calls, no cross-references
    // INPUT: plan with add(2,3) -> †state.sum, double(x:5) -> †state.twice
    const r = Reactor.create({ llm: stubLLM });
    r.use(arithAdapter);
    const planMsg: PlanMessage = {
      type: 'plan',
      plan: {
        title: 'arith-flow',
        description: 'add then double',
        reasoning: 'two independent steps',
        calls: [
          { _tool: 'add', _outputPath: '†state.sum', a: 2, b: 3 },
          { _tool: 'double', _outputPath: '†state.twice', x: 5 },
        ],
        dataFlow: [],
      },
    };
    // EXPECTED
    const { solution: sol } = await r.execute(planIdea(planMsg));
    const out = sol.output as Record<string, unknown>;
    expect(out.sum).toEqual({ result: 5 });
    expect(out.twice).toEqual({ result: 10 });
    expect(sol.calls).toHaveLength(2);
    expect(sol.calls[0]?._tool).toBe('add');
    expect(sol.calls[1]?._tool).toBe('double');
  });

  it('resolves †state.X refs in call args from prior outputs', async () => {
    // SCENARIO: call 1 depends on call 0's output via †state.sum.result
    // INPUT: add(2,3) -> †state.sum; double(x: †state.sum.result) -> †state.twice
    const r = Reactor.create({ llm: stubLLM });
    r.use(arithAdapter);
    const planMsg: PlanMessage = {
      type: 'plan',
      plan: {
        title: 'add-then-double',
        description: 'sequential',
        reasoning: 'second step reads first',
        calls: [
          { _tool: 'add', _outputPath: '†state.sum', a: 2, b: 3 },
          { _tool: 'double', _outputPath: '†state.twice', x: '†state.sum.result' },
        ],
        dataFlow: [{ from: { call: 0, path: 'result' }, to: { call: 1, path: 'x' } }],
      },
    };
    // EXPECTED
    const { solution: sol } = await r.execute(planIdea(planMsg));
    const out = sol.output as Record<string, unknown>;
    expect(out.sum).toEqual({ result: 5 });
    expect(out.twice).toEqual({ result: 10 });
  });

  it('throws when a plan call references an unknown tool', async () => {
    // SCENARIO: plan asks for a tool that no adapter registered
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    r.use(arithAdapter);
    const planMsg: PlanMessage = {
      type: 'plan',
      plan: {
        title: 'broken',
        description: 'unknown tool',
        reasoning: 'will fail',
        calls: [{ _tool: 'multiply', _outputPath: '†state.x' }],
      },
    };
    // EXPECTED
    await expect(r.execute(planIdea(planMsg))).rejects.toThrow(/multiply/);
  });

  it('appends one success ExperienceRecord per executed call', async () => {
    // SCENARIO: experience repository observes each tool execution
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    r.use(arithAdapter);
    const planMsg: PlanMessage = {
      type: 'plan',
      plan: {
        title: 'two-step',
        description: '',
        reasoning: '',
        calls: [
          { _tool: 'add', _outputPath: '†state.s', a: 1, b: 2 },
          { _tool: 'double', _outputPath: '†state.d', x: 7 },
        ],
      },
    };
    await r.execute(planIdea(planMsg));
    // EXPECTED
    const records = await r.getRepositories().experience.list({});
    expect(records).toHaveLength(2);
    expect(records.map((rec) => rec.toolName).sort()).toEqual(['add', 'double']);
    for (const rec of records) {
      expect(rec.outcome).toBe('success');
      expect(typeof rec.durationMs).toBe('number');
    }
  });

  it('logs a failure ExperienceRecord and re-throws when an activity throws', async () => {
    // SCENARIO: failing tool aborts the batch
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    r.use(failingAdapter);
    const planMsg: PlanMessage = {
      type: 'plan',
      plan: {
        title: 'will-fail',
        description: '',
        reasoning: '',
        calls: [{ _tool: 'boom', _outputPath: '†state.x' }],
      },
    };
    // EXPECTED
    await expect(r.execute(planIdea(planMsg))).rejects.toThrow(/kaboom/);
    const records = await r.getRepositories().experience.list({});
    expect(records).toHaveLength(1);
    expect(records[0]?.outcome).toBe('failure');
    expect(records[0]?.toolName).toBe('boom');
  });

  it('preserves IdeaMeta from context onto Solution', async () => {
    // SCENARIO: plan idea includes a MetaMessage with identity
    // INPUT
    const meta: IdeaMeta = {
      domain: 'reactor.test',
      path: '/scenarios/batch-1',
      version: '1.0.0',
      branches: ['main'],
      createdAt: new Date().toISOString(),
    };
    const r = Reactor.create({ llm: stubLLM });
    r.use(arithAdapter);
    const planMsg: PlanMessage = {
      type: 'plan',
      plan: {
        title: 'meta-aware',
        description: '',
        reasoning: '',
        calls: [{ _tool: 'add', _outputPath: '†state.sum', a: 4, b: 4 }],
      },
    };
    // EXPECTED
    const { solution: sol } = await r.execute(planIdea(planMsg, meta));
    expect(sol.meta).toEqual(meta);
  });
  it('returns the Idea triplet: its schema, a new context container and the solution (DEV-1779)', async () => {
    // SCENARIO: a batch Idea with a MetaMessage and one plan call
    // INPUT: schema {type: object}, context [meta, plan add(4, 4) -> †state.sum]
    // EXPECTED: exactly {schema, context, solution: {meta, calls: [the call], output: {sum: {result: 8}}}}; the context is a new array
    const meta: IdeaMeta = {
      domain: 'reactor.test',
      path: '/scenarios/triplet',
      version: '1.0.0',
      branches: ['main'],
      createdAt: '2026-11-26T12:00:00.000Z',
    };
    const r = Reactor.create({ llm: stubLLM });
    r.use(arithAdapter);
    const call = { _tool: 'add', _outputPath: '†state.sum', a: 4, b: 4 };
    const planMsg: PlanMessage = {
      type: 'plan',
      plan: { title: 'triplet', description: '', reasoning: '', calls: [call] },
    };
    const idea = planIdea(planMsg, meta);

    const result = await r.execute(idea);

    expect(result).toStrictEqual({
      schema: { type: 'object' },
      context: [{ type: 'meta', meta }, planMsg],
      solution: { meta, calls: [call], output: { sum: { result: 8 } } },
    });
    expect(result.context === idea.context).toBe(false);
  });
});
