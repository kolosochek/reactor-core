import { describe, it, expect, vi } from 'vitest';
import { Reactor } from '../reactor/Reactor.js';
import { IdeaBuilder, createMeta } from '../reactor/IdeaBuilder.js';
import type { LLMProvider, ActivityContext } from '../types/index.js';

const stubLLM: LLMProvider = {
  name: 'stub',
  async complete() {
    return { content: '', model: 'stub' };
  },
};

describe('Reactor.execute ActivityContext propagation', () => {
  it('direct mode: ctx receives llm, signal, onProgress', async () => {
    // SCENARIO: direct execution invokes a single activity with full ctx
    // INPUT: Idea with DataMessage._call; Reactor created with stubLLM; opts pass signal+onProgress
    // EXPECTED: activity received ctx whose llm is stubLLM, signal is the AbortSignal, onProgress is the function
    let captured: ActivityContext | null = null;
    const r = Reactor.create({ llm: stubLLM });
    r.use({
      name: 'capture-adapter',
      version: '0.1.0',
      tools: [
        {
          name: 'capture',
          description: 'capture ctx',
          category: 'transformation',
          inputSchema: { type: 'object' },
        },
      ],
      activities: {
        capture: async (_input, ctx) => {
          captured = ctx;
          return { ok: true };
        },
      },
    });

    const ac = new AbortController();
    const onProgress = vi.fn();
    const idea = {
      schema: { type: 'object' as const },
      context: [
        { type: 'meta' as const, role: 'system' as const, meta: createMeta('test', '/x') },
        {
          type: 'data' as const,
          role: 'system' as const,
          data: {},
          _call: { _tool: 'capture', _outputPath: '†state.out' },
        },
      ],
      solution: null,
    };

    await r.execute(idea, { signal: ac.signal, onProgress });

    expect(captured).not.toBeNull();
    if (captured === null) throw new Error('captured was null');
    const ctx: ActivityContext = captured;
    expect(ctx.llm).toBe(stubLLM);
    expect(ctx.signal).toBe(ac.signal);
    expect(ctx.onProgress).toBe(onProgress);
  });

  it('batch mode: ctx receives llm, signal, onProgress per call', async () => {
    // SCENARIO: batch with 2 PlanCalls invokes activity twice; each invocation receives ctx
    // INPUT: PlanMessage with two calls; Reactor with stubLLM; opts pass signal+onProgress
    // EXPECTED: both invocations capture the same llm/signal/onProgress; state is the same object reference
    const captures: ActivityContext[] = [];
    const r = Reactor.create({ llm: stubLLM });
    r.use({
      name: 'capture-adapter',
      version: '0.1.0',
      tools: [
        {
          name: 'capture',
          description: 'capture ctx',
          category: 'transformation',
          inputSchema: { type: 'object' },
        },
      ],
      activities: {
        capture: async (_input, ctx) => {
          captures.push(ctx);
          return { ok: true };
        },
      },
    });

    const ac = new AbortController();
    const onProgress = vi.fn();
    const idea = {
      schema: { type: 'object' as const },
      context: [
        { type: 'meta' as const, role: 'system' as const, meta: createMeta('test', '/x') },
        {
          type: 'plan' as const,
          role: 'system' as const,
          plan: {
            title: 't',
            description: '',
            reasoning: '',
            calls: [
              { _tool: 'capture', _outputPath: '†state.a' },
              { _tool: 'capture', _outputPath: '†state.b' },
            ],
            dataFlow: [],
          },
        },
      ],
      solution: null,
    };

    await r.execute(idea, { signal: ac.signal, onProgress });

    expect(captures.length).toBe(2);
    for (const ctx of captures) {
      expect(ctx.llm).toBe(stubLLM);
      expect(ctx.signal).toBe(ac.signal);
      expect(ctx.onProgress).toBe(onProgress);
    }
    // state is shared across the batch (per executeBatch design)
    expect(captures[0]?.state).toBe(captures[1]?.state);
  });

  it('execute without opts: signal and onProgress are undefined; llm always set', async () => {
    // SCENARIO: caller doesn't pass opts; ctx still gets llm but signal/onProgress are undefined
    // INPUT: Idea, Reactor with stubLLM, no opts
    // EXPECTED: ctx.llm = stubLLM; ctx.signal = undefined; ctx.onProgress = undefined
    let captured: ActivityContext | null = null;
    const r = Reactor.create({ llm: stubLLM });
    r.use({
      name: 'capture-adapter',
      version: '0.1.0',
      tools: [
        {
          name: 'capture',
          description: 'capture ctx',
          category: 'transformation',
          inputSchema: { type: 'object' },
        },
      ],
      activities: {
        capture: async (_input, ctx) => {
          captured = ctx;
          return { ok: true };
        },
      },
    });

    const idea = {
      schema: { type: 'object' as const },
      context: [
        { type: 'meta' as const, role: 'system' as const, meta: createMeta('test', '/x') },
        {
          type: 'data' as const,
          role: 'system' as const,
          data: {},
          _call: { _tool: 'capture', _outputPath: '†state.out' },
        },
      ],
      solution: null,
    };

    await r.execute(idea);

    expect(captured).not.toBeNull();
    if (captured === null) throw new Error('captured was null');
    const ctx: ActivityContext = captured;
    expect(ctx.llm).toBe(stubLLM);
    expect(ctx.signal).toBeUndefined();
    expect(ctx.onProgress).toBeUndefined();
  });
});
