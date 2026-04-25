// src/reactor/__tests__/tool-effectiveness.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it, beforeEach } from 'vitest';
import {
  createToolEffectivenessContext,
  formatToolEffectivenessForPrompt,
} from '../ToolEffectivenessContext.js';
import { InMemoryRepositories } from '../../repositories/in-memory.js';
import type { ToolMetrics, RankedTool } from '../../types/index.js';

describe('ToolEffectivenessContext (factory)', () => {
  let repos: InMemoryRepositories;
  let ctx: ReturnType<typeof createToolEffectivenessContext>;

  beforeEach(() => {
    repos = new InMemoryRepositories();
    ctx = createToolEffectivenessContext({ tools: repos.tools });
  });

  const make = (overrides: Partial<ToolMetrics> & Pick<ToolMetrics, 'toolRef' | 'capabilityName'>): ToolMetrics => ({
    toolRef: overrides.toolRef,
    capabilityName: overrides.capabilityName,
    classification: overrides.classification ?? 'stable',
    successRate: overrides.successRate ?? 0.5,
    totalExecutions: overrides.totalExecutions ?? 10,
    avgDuration: overrides.avgDuration ?? 100,
    crystallizationScore: overrides.crystallizationScore ?? 0.5,
    domain: overrides.domain ?? 'hhru',
    lastUpdatedAt: overrides.lastUpdatedAt,
  });

  describe('loadForPlanning', () => {
    it('returns RankedTool[] mapped from ToolMetrics filtered by domain', async () => {
      // SCENARIO: 2 hhru tools, 1 other
      // INPUT
      await repos.tools.upsert(make({ toolRef: 'hhru:fetch:1', capabilityName: 'fetch', classification: 'high_value' }));
      await repos.tools.upsert(make({ toolRef: 'hhru:parse:1', capabilityName: 'parse' }));
      await repos.tools.upsert(make({ toolRef: 'other:tool:1', capabilityName: 'tool', domain: 'other' }));
      // EXPECTED
      const ranked = await ctx.loadForPlanning('hhru');
      expect(ranked).toHaveLength(2);
      expect(ranked.map((r) => r.ref).sort()).toEqual(['hhru:fetch:1', 'hhru:parse:1']);
      expect(ranked[0]?.capabilityName).toBeDefined();
    });

    it('returns [] on repository error', async () => {
      // SCENARIO: tools.list throws
      // INPUT
      const broken = createToolEffectivenessContext({
        tools: {
          list: async () => { throw new Error('boom'); },
          get: async () => null,
          upsert: async () => {},
        },
      });
      // EXPECTED
      expect(await broken.loadForPlanning('hhru')).toEqual([]);
    });

    it('returns [] when repo has no tools for the domain', async () => {
      // SCENARIO: only 'other' domain tools exist
      // INPUT
      await repos.tools.upsert(make({ toolRef: 'other:tool:1', capabilityName: 'tool', domain: 'other' }));
      // EXPECTED
      expect(await ctx.loadForPlanning('hhru')).toEqual([]);
    });
  });

  describe('formatToolEffectivenessForPrompt', () => {
    it('returns empty string for no tools', () => {
      // SCENARIO: empty input
      // EXPECTED
      expect(formatToolEffectivenessForPrompt([])).toBe('');
    });

    it('groups by classification with section headers', () => {
      // SCENARIO: one of each classification
      // INPUT
      const tools: RankedTool[] = [
        { ref: 'a', capabilityName: 'a', classification: 'high_value', successRate: 0.9, totalExecutions: 100, avgDuration: 50, crystallizationScore: 0.9 },
        { ref: 'b', capabilityName: 'b', classification: 'stable', successRate: 0.7, totalExecutions: 50, avgDuration: 100, crystallizationScore: 0.5 },
        { ref: 'c', capabilityName: 'c', classification: 'degrading', successRate: 0.4, totalExecutions: 20, avgDuration: 200, crystallizationScore: 0.2 },
        { ref: 'd', capabilityName: 'd', classification: 'unreliable', successRate: 0.1, totalExecutions: 5, avgDuration: 0, crystallizationScore: 0 },
      ];
      const out = formatToolEffectivenessForPrompt(tools);
      // EXPECTED
      expect(out).toContain('High-Confidence Tools');
      expect(out).toContain('Stable Tools');
      expect(out).toContain('Degrading Tools');
      expect(out).toContain('Unreliable Tools');
      expect(out).toContain('When generating the plan:');
      expect(out).toContain('avoid if possible');
      expect(out).toContain('AVOID');
      // duration=0 reports N/A
      expect(out).toContain('avg N/A');
    });
  });
});
