// src/reactor/__tests__/execute-scenario.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import { MissingDomainError, Reactor } from '../Reactor.js';
import type {
  Adapter,
  DomainContext,
  Idea,
  IdeaMeta,
  InputMessage,
  LLMProvider,
  MetaMessage,
} from '../../types/index.js';

const testDomain: DomainContext = {
  type: 'domain',
  domain: 'test',
  description: 'test domain for scenario mode',
  entities: ['item'],
  actions: ['discover'],
  constraints: {},
};

const fixedLLM = (toolPick: { tool: string; input: Record<string, unknown> }): LLMProvider => ({
  name: 'fixed',
  async complete() {
    return { content: JSON.stringify(toolPick), model: 'fixed' };
  },
});

const echoAdapter: Adapter = {
  name: 'echo',
  version: '0.0.1',
  tools: [{ name: 'echo', description: 'echo input verbatim', category: 'processing' }],
  activities: { echo: async (input) => input },
  domain: testDomain,
};

const scenarioIdea = (input: string, meta?: IdeaMeta): Idea => {
  const inputMsg: InputMessage = { type: 'input', input };
  const context: Idea['context'] = meta !== undefined
    ? [{ type: 'meta', meta } as MetaMessage, inputMsg]
    : [inputMsg];
  return { schema: { type: 'object' }, context, solution: null };
};

describe('execute(idea) - scenario mode', () => {
  it('throws MissingDomainError when no domain has been registered', async () => {
    // SCENARIO: scenario mode requires at least one adapter with a domain
    // INPUT
    const r = Reactor.create({ llm: fixedLLM({ tool: 'echo', input: {} }) });
    // EXPECTED
    await expect(r.execute(scenarioIdea('do something'))).rejects.toThrow(MissingDomainError);
  });

  it('runs the LLM-selected tool and returns its output as Solution.output', async () => {
    // SCENARIO: LLM picks "echo" with payload, activity returns the payload
    // INPUT
    const r = Reactor.create({ llm: fixedLLM({ tool: 'echo', input: { msg: 'from-llm' } }) });
    r.use(echoAdapter);
    // EXPECTED
    const { solution: sol } = await r.execute(scenarioIdea('echo something'));
    expect(sol.output).toEqual({ msg: 'from-llm' });
    expect(sol.calls).toHaveLength(1);
    expect(sol.calls[0]?._tool).toBe('echo');
  });

  it('throws when the LLM picks an unregistered tool', async () => {
    // SCENARIO: LLM hallucinates a tool name
    // INPUT
    const r = Reactor.create({ llm: fixedLLM({ tool: 'phantom', input: {} }) });
    r.use(echoAdapter);
    // EXPECTED
    await expect(r.execute(scenarioIdea('do something'))).rejects.toThrow(/phantom/);
  });

  it('appends a success ExperienceRecord on activity completion', async () => {
    // SCENARIO: experience repository observes scenario-mode tool execution
    // INPUT
    const r = Reactor.create({ llm: fixedLLM({ tool: 'echo', input: { hello: 'world' } }) });
    r.use(echoAdapter);
    await r.execute(scenarioIdea('echo'));
    // EXPECTED
    const records = await r.getRepositories().experience.list({});
    expect(records).toHaveLength(1);
    expect(records[0]?.toolName).toBe('echo');
    expect(records[0]?.outcome).toBe('success');
  });

  it('preserves IdeaMeta from context onto Solution', async () => {
    // SCENARIO: idea includes a MetaMessage with identity
    // INPUT
    const meta: IdeaMeta = {
      domain: 'reactor.test',
      path: '/scenarios/scenario-1',
      version: '1.0.0',
      branches: ['main'],
      createdAt: new Date().toISOString(),
    };
    const r = Reactor.create({ llm: fixedLLM({ tool: 'echo', input: { x: 1 } }) });
    r.use(echoAdapter);
    // EXPECTED
    const { solution: sol } = await r.execute(scenarioIdea('echo with meta', meta));
    expect(sol.meta).toEqual(meta);
  });
  it('returns the Idea triplet: its schema, a new context container and the solution (DEV-1779)', async () => {
    // SCENARIO: a scenario Idea with a MetaMessage; the LLM picks echo with {x: 1}
    // INPUT: schema {type: object}, context [meta, input «echo the triplet»]
    // EXPECTED: exactly {schema, context, solution: {meta, calls: [{_tool: echo, x: 1}], output: {x: 1}}}; the context is a new array
    const meta: IdeaMeta = {
      domain: 'reactor.test',
      path: '/scenarios/triplet',
      version: '1.0.0',
      branches: ['main'],
      createdAt: '2026-11-26T12:00:00.000Z',
    };
    const r = Reactor.create({ llm: fixedLLM({ tool: 'echo', input: { x: 1 } }) });
    r.use(echoAdapter);
    const idea = scenarioIdea('echo the triplet', meta);

    const result = await r.execute(idea);

    expect(result).toStrictEqual({
      schema: { type: 'object' },
      context: [{ type: 'meta', meta }, { type: 'input', input: 'echo the triplet' }],
      solution: { meta, calls: [{ _tool: 'echo', x: 1 }], output: { x: 1 } },
    });
    expect(result.context === idea.context).toBe(false);
  });
});
