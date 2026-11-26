// src/__tests__/integration.test.ts
// SCENARIO->INPUT->EXPECTED
// Consumer assembles Reactor + custom adapter + custom repos and exercises
// direct / batch / scenario modes through the public barrel.

import { describe, expect, it } from 'vitest';
import {
  Reactor,
  createMeta,
  InMemoryRepositories,
} from '../index.js';
import type {
  Adapter,
  DataMessage,
  DomainContext,
  Idea,
  InputMessage,
  LLMProvider,
  MetaMessage,
  PlanMessage,
} from '../index.js';

const fakeLLM: LLMProvider = {
  name: 'fake',
  async complete() {
    return {
      content: JSON.stringify({ tool: 'echo', input: { x: 1 } }),
      model: 'fake',
    };
  },
};

const demoDomain: DomainContext = {
  type: 'domain',
  domain: 'demo',
  description: 'integration-test demo domain',
  entities: ['item'],
  actions: ['echo', 'increment'],
  constraints: {},
};

const baseAdapter: Adapter = {
  name: 'demo',
  version: '0.0.1',
  tools: [
    { name: 'echo', description: 'echo input', category: 'processing' },
    { name: 'add1', description: 'increment n by 1', category: 'processing' },
  ],
  activities: {
    echo: async (input) => input,
    add1: async (input) => {
      const { n } = input as { n: number };
      return { n: n + 1 };
    },
  },
  domain: demoDomain,
};

const meta = createMeta('demo', '/integration/test', { version: '1.0.0' });

describe('Integration: full consumer flow', () => {
  it('direct mode: explicit tool call returns activity output', async () => {
    // SCENARIO: idea has DataMessage._call to a registered tool
    // INPUT
    const r = Reactor.create({ llm: fakeLLM });
    r.use(baseAdapter);
    const call = { _tool: 'echo', x: 42 };
    const dataMsg: DataMessage = { type: 'data', data: call, _call: call };
    const metaMsg: MetaMessage = { type: 'meta', meta };
    const idea: Idea = {
      schema: { type: 'object' },
      context: [metaMsg, dataMsg],
      solution: null,
    };
    // EXPECTED
    const { solution: sol } = await r.execute(idea);
    expect(sol.output).toEqual(call);
    expect(sol.meta).toEqual(meta);
  });

  it('batch mode: 2-step plan with †state.X dependency between calls', async () => {
    // SCENARIO: canonical PlanMessage with calls + dataFlow; second call reads first
    // INPUT
    const r = Reactor.create({ llm: fakeLLM });
    r.use(baseAdapter);
    const planMsg: PlanMessage = {
      type: 'plan',
      plan: {
        title: 'increment-twice',
        description: 'add1 then add1 again on prior result',
        reasoning: 'sequential dependency',
        calls: [
          { _tool: 'add1', _outputPath: '†state.first', n: 1 },
          { _tool: 'add1', _outputPath: '†state.second', n: '†state.first.n' },
        ],
        dataFlow: [{ from: { call: 0, path: 'n' }, to: { call: 1, path: 'n' } }],
      },
    };
    const idea: Idea = {
      schema: { type: 'object' },
      context: [planMsg],
      solution: null,
    };
    // EXPECTED
    const { solution: sol } = await r.execute(idea);
    const out = sol.output as Record<string, unknown>;
    expect(out.first).toEqual({ n: 2 });
    expect(out.second).toEqual({ n: 3 });
    expect(sol.calls).toHaveLength(2);
  });

  it('scenario mode: LLM-selected tool runs and returns its output', async () => {
    // SCENARIO: idea has only an InputMessage; LLM picks "echo"
    // INPUT
    const r = Reactor.create({ llm: fakeLLM });
    r.use(baseAdapter);
    const inputMsg: InputMessage = { type: 'input', input: 'echo something' };
    const idea: Idea = {
      schema: { type: 'object' },
      context: [inputMsg],
      solution: null,
    };
    // EXPECTED: fakeLLM returns {tool:'echo', input:{x:1}}, echo returns its input
    const { solution: sol } = await r.execute(idea);
    expect(sol.output).toEqual({ x: 1 });
  });

  it('experience records persist across multiple executes via custom repositories', async () => {
    // SCENARIO: adapter-provided InMemoryRepositories collects records from many runs
    // INPUT
    const repos = new InMemoryRepositories();
    const customAdapter: Adapter = { ...baseAdapter, repositories: repos };
    const r = Reactor.create({ llm: fakeLLM });
    r.use(customAdapter);

    const directCall = { _tool: 'echo', x: 1 };
    await r.execute({
      schema: { type: 'object' },
      context: [{ type: 'data', data: directCall, _call: directCall } as DataMessage],
      solution: null,
    });

    const planMsg: PlanMessage = {
      type: 'plan',
      plan: {
        title: 'simple',
        description: '',
        reasoning: '',
        calls: [{ _tool: 'add1', _outputPath: '†state.r', n: 10 }],
      },
    };
    await r.execute({ schema: { type: 'object' }, context: [planMsg], solution: null });

    // EXPECTED: 2 records (one per execute call)
    const records = await repos.experience.list({});
    expect(records).toHaveLength(2);
    expect(records.map((rec) => rec.toolName).sort()).toEqual(['add1', 'echo']);
    for (const rec of records) {
      expect(rec.outcome).toBe('success');
      expect(typeof rec.durationMs).toBe('number');
    }
  });
});
