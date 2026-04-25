// src/reactor/__tests__/reactor-use.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import { Reactor } from '../Reactor.js';
import type { Adapter, LLMProvider } from '../../types/index.js';

const stubLLM: LLMProvider = {
  name: 'stub',
  async complete() {
    return { content: '', model: 'stub' };
  },
};

const adapter: Adapter = {
  name: 'a',
  version: '0.0.1',
  tools: [{ name: 'echo', description: 'echo', category: 'processing' }],
  activities: {
    echo: async (input: unknown) => input,
  },
};

describe('Reactor.use()', () => {
  it('registers an adapter and exposes its tools', () => {
    // SCENARIO: register a single adapter
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    r.use(adapter);
    // EXPECTED
    expect(r.hasTool('echo')).toBe(true);
  });

  it('throws on tool name collision', () => {
    // SCENARIO: two adapters with the same tool name
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    r.use(adapter);
    // EXPECTED
    expect(() => r.use(adapter)).toThrow(/Tool name collision/);
  });

  it('uses InMemoryRepositories by default', () => {
    // SCENARIO: no adapter provides repositories
    // INPUT
    const r = Reactor.create({ llm: stubLLM });
    // EXPECTED
    const repos = r.getRepositories();
    expect(repos.lessons).toBeDefined();
    expect(repos.experience).toBeDefined();
    expect(repos.ideas).toBeDefined();
    expect(repos.predictions).toBeDefined();
  });

  it('accepts adapter-provided repositories and warns on subsequent override', () => {
    // SCENARIO: first adapter provides repos (no warn); second provides repos (warn)
    // INPUT
    const warnings: string[] = [];
    const origWarn = console.warn;
    console.warn = (msg: string): void => {
      warnings.push(msg);
    };
    try {
      const r = Reactor.create({ llm: stubLLM });
      const customAdapter: Adapter = {
        name: 'b',
        version: '0.0.1',
        tools: [{ name: 'other', description: 'o', category: 'processing' }],
        activities: { other: async () => 'x' },
        repositories: {
          lessons: { list: async () => [], upsert: async () => {}, remove: async () => {} },
          experience: { append: async () => {}, list: async () => [] },
          ideas: { save: async () => 'id', load: async () => null, list: async () => [] },
          predictions: { save: async () => {}, list: async () => [] },
          tools: {
            list: async () => [],
            get: async () => null,
            upsert: async () => {},
          },
        },
      };
      r.use(customAdapter);
      // EXPECTED: first repo provider does not warn
      expect(warnings.some((w) => w.includes('Repository override'))).toBe(false);
      // INPUT: a second adapter that also provides repositories
      r.use({
        name: 'c',
        version: '0.0.1',
        tools: [],
        activities: {},
        repositories: customAdapter.repositories,
      });
      // EXPECTED: now it warns
      expect(warnings.some((w) => w.includes('Repository override'))).toBe(true);
    } finally {
      console.warn = origWarn;
    }
  });
});
