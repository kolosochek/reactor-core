// src/reactor/__tests__/execute-direct.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import { Reactor } from '../Reactor.js';
import type {
  Adapter,
  DataMessage,
  Idea,
  IdeaMeta,
  LLMProvider,
  MetaMessage,
} from '../../types/index.js';

const stubLLM: LLMProvider = {
  name: 'stub',
  async complete() {
    return { content: '', model: 'stub' };
  },
};

const echoAdapter: Adapter = {
  name: 'echo-adapter',
  version: '0.0.1',
  tools: [
    {
      name: 'echo',
      description: 'echo input',
      category: 'processing',
      inputSchema: { type: 'object' },
    },
  ],
  activities: {
    echo: async (input) => ({ echoed: input }),
  },
};

const directIdea = (call: { _tool: string; [k: string]: unknown }): Idea => {
  const dataMsg: DataMessage = {
    type: 'data',
    data: call,
    _call: call,
  };
  return {
    schema: { type: 'object' },
    context: [dataMsg],
    solution: null,
  };
};

describe('execute(idea) - direct mode', () => {
  it('runs a single tool call from a direct Idea', async () => {
    // SCENARIO: idea has a DataMessage with _call to a registered tool
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    r.use(echoAdapter);
    const call = { _tool: 'echo', message: 'hi' };
    // EXPECTED
    const { solution: sol } = await r.execute(directIdea(call));
    expect(sol.output).toEqual({ echoed: call });
    expect(sol.calls).toHaveLength(1);
    expect(sol.calls[0]?._tool).toBe('echo');
  });

  it('throws if the called tool has no registered activity', async () => {
    // SCENARIO: _call references an unknown tool
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    // EXPECTED
    await expect(r.execute(directIdea({ _tool: 'missing' }))).rejects.toThrow(/missing/);
  });

  it('appends a success ExperienceRecord on activity completion', async () => {
    // SCENARIO: experience repository observes the tool execution
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    r.use(echoAdapter);
    await r.execute(directIdea({ _tool: 'echo', message: 'hello' }));
    // EXPECTED
    const records = await r.getRepositories().experience.list({});
    expect(records).toHaveLength(1);
    expect(records[0]?.toolName).toBe('echo');
    expect(records[0]?.outcome).toBe('success');
    expect(typeof records[0]?.durationMs).toBe('number');
  });

  it('preserves IdeaMeta from context onto Solution', async () => {
    // SCENARIO: idea includes a MetaMessage with identity
    // INPUT
    const meta: IdeaMeta = {
      domain: 'reactor.test',
      path: '/scenarios/echo-1',
      version: '1.0.0',
      branches: ['main'],
      createdAt: new Date().toISOString(),
    };
    const metaMsg: MetaMessage = { type: 'meta', meta };
    const call = { _tool: 'echo', message: 'meta-aware' };
    const dataMsg: DataMessage = { type: 'data', data: call, _call: call };
    const idea: Idea = {
      schema: { type: 'object' },
      context: [metaMsg, dataMsg],
      solution: null,
    };
    const r = Reactor.create({ llm: stubLLM });
    r.use(echoAdapter);
    // EXPECTED
    const { solution: sol } = await r.execute(idea);
    expect(sol.meta).toEqual(meta);
  });

  it('throws when context has neither plan, input, nor data._call', async () => {
    // SCENARIO: cannot detect mode
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    const idea: Idea = {
      schema: { type: 'object' },
      context: [],
      solution: null,
    };
    // EXPECTED
    await expect(r.execute(idea)).rejects.toThrow(/Cannot detect/);
  });
  it('returns the Idea triplet: its schema, a new context container and the solution (DEV-1779)', async () => {
    // SCENARIO: a direct Idea with a MetaMessage; Edict 02_protocol.md:79, an Ideator returns a new Idea container
    // INPUT: schema {type: object}, context [meta, data._call echo]
    // EXPECTED: exactly {schema, context, solution: {meta, calls: [call], output}}; the context is a new array with the same messages
    const meta: IdeaMeta = {
      domain: 'reactor.test',
      path: '/scenarios/triplet',
      version: '1.0.0',
      branches: ['main'],
      createdAt: '2026-11-26T12:00:00.000Z',
    };
    const metaMsg: MetaMessage = { type: 'meta', meta };
    const call = { _tool: 'echo', message: 'triplet' };
    const dataMsg: DataMessage = { type: 'data', data: call, _call: call };
    const idea: Idea = { schema: { type: 'object' }, context: [metaMsg, dataMsg], solution: null };
    const r = Reactor.create({ llm: stubLLM });
    r.use(echoAdapter);

    const result = await r.execute(idea);

    expect(result).toStrictEqual({
      schema: { type: 'object' },
      context: [metaMsg, dataMsg],
      solution: { meta, calls: [call], output: { echoed: call } },
    });
    expect(result.context === idea.context).toBe(false);
  });
});
