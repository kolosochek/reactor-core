// src/reactor/__tests__/plan-generator.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it, vi } from 'vitest';
import {
  createPlanGenerator,
  formatPathWarnings,
  formatConstraintWarnings,
  validatePlanAcyclic,
  type GeneratedPlan,
  type GeneratePlanInputs,
  type ConstraintFeasibilityForPrompt,
} from '../PlanGenerator.js';
import type { CapabilityAssessment } from '../CapabilityMapper.js';
import type {
  LLMProvider,
  LLMCompletionRequest,
  LLMCompletionResponse,
  HistoricalContext,
  InterpretedIntent,
  Tool,
  RequiredCapability,
} from '../../types/index.js';

const stubLLM = (response: unknown): LLMProvider => ({
  name: 'stub',
  async complete() {
    return { content: JSON.stringify(response), model: 'stub-1' };
  },
});

const failingLLM: LLMProvider = {
  name: 'broken',
  async complete() {
    throw new Error('llm down');
  },
};

const baseHistorical: HistoricalContext = {
  precedents: [],
  stats: { totalRuns: 0, successRate: 0, avgIterations: 0, avgDuration: 0 },
  recommendations: { tools: [], avoidPatterns: [] },
};

const baseIntent: InterpretedIntent = {
  domain: 'test',
  action: 'fetch',
  subject: 'items',
  constraints: { city: 'TestCity' },
  reasoning: 'test stub',
  confidence: 0.9,
};

const baseRequired: RequiredCapability[] = [
  {
    name: 'fetch',
    reason: 'retrieve remote items',
    priority: 'critical',
    signature: { input: {}, output: {} },
  },
];

const baseAssessment: CapabilityAssessment = {
  required: baseRequired,
  explicit: ['fetch'],
  latent: [],
  missing: [],
  feasible: true,
  confidence: 'high',
};

const baseTools: Tool[] = [
  {
    name: 'fetch',
    description: 'fetch a remote resource',
    category: 'query',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string' },
      },
    },
  },
];

const baseInputs: GeneratePlanInputs = {
  intent: baseIntent,
  assessment: baseAssessment,
  tools: baseTools,
  historicalContext: baseHistorical,
};

describe('PlanGenerator', () => {
  describe('formatPathWarnings (pure)', () => {
    it('returns empty when no path-correction lessons', () => {
      // SCENARIO: lessons without path_correction evidence
      // INPUT: anti_pattern lesson with non-path failureContext
      const out = formatPathWarnings([
        { type: 'anti_pattern', classification: 'avoid', evidence: { failureContext: '{"type":"other"}' } },
      ]);
      // EXPECTED
      expect(out).toBe('');
    });

    it('formats path corrections with markdown bullets', () => {
      // SCENARIO: lesson encodes a path correction (incorrectPath -> correctPath)
      // INPUT: one anti_pattern lesson with path_correction evidence
      const out = formatPathWarnings([
        {
          type: 'anti_pattern',
          classification: 'avoid',
          evidence: {
            failureContext: JSON.stringify({
              type: 'path_correction',
              tool: 'fetch',
              incorrectPath: '†state.x',
              correctPath: '†state.y',
            }),
          },
        },
      ]);
      // EXPECTED
      expect(out).toContain('Path Reference Warnings');
      expect(out).toContain('†state.x');
      expect(out).toContain('†state.y');
      expect(out).toContain('tool: fetch');
    });

    it('skips malformed JSON evidence silently', () => {
      // SCENARIO: failureContext is not valid JSON
      // INPUT: lesson with broken JSON
      const out = formatPathWarnings([
        { type: 'anti_pattern', classification: 'avoid', evidence: { failureContext: '{not-json' } },
      ]);
      // EXPECTED
      expect(out).toBe('');
    });
  });

  describe('formatConstraintWarnings (pure)', () => {
    it('returns empty when nothing unsupported or approximable', () => {
      // SCENARIO: all constraints supported
      // INPUT
      const f: ConstraintFeasibilityForPrompt = {
        supported: ['city'],
        derivable: [],
        approximable: [],
        unsupported: [],
        warnings: [],
      };
      // EXPECTED
      expect(formatConstraintWarnings(f)).toBe('');
    });

    it('emits unsupported + approximable + derivable sections', () => {
      // SCENARIO: mixed feasibility
      // INPUT
      const f: ConstraintFeasibilityForPrompt = {
        supported: [],
        derivable: [{ name: 'mood', via: 'fulltext' }],
        approximable: [{ name: 'price', fallback: { priceRange: 'low' } }],
        unsupported: [{ name: 'vibe', alternative: 'pass to recovery hint' }],
        warnings: [],
      };
      // EXPECTED
      const out = formatConstraintWarnings(f);
      expect(out).toContain('Unsupported');
      expect(out).toContain('vibe');
      expect(out).toContain('Approximated');
      expect(out).toContain('priceRange="low"');
      expect(out).toContain('Derivable');
      expect(out).toContain('mood');
    });
  });

  describe('validatePlanAcyclic (pure)', () => {
    it('returns true for empty plan', () => {
      // SCENARIO: no calls
      // INPUT
      const p: GeneratedPlan = { title: '', description: '', calls: [], dataFlow: [], reasoning: '' };
      // EXPECTED
      expect(validatePlanAcyclic(p)).toBe(true);
    });

    it('returns true for linear DAG', () => {
      // SCENARIO: 0 -> 1 -> 2 (no cycles)
      // INPUT
      const p: GeneratedPlan = {
        title: '', description: '', reasoning: '',
        calls: [{ _tool: 'a' }, { _tool: 'b' }, { _tool: 'c' }],
        dataFlow: [
          { from: { call: 0, path: 'r' }, to: { call: 1, path: 'in' } },
          { from: { call: 1, path: 'r' }, to: { call: 2, path: 'in' } },
        ],
      };
      // EXPECTED
      expect(validatePlanAcyclic(p)).toBe(true);
    });

    it('returns false when a 2-cycle exists', () => {
      // SCENARIO: 0 -> 1 and 1 -> 0
      // INPUT
      const p: GeneratedPlan = {
        title: '', description: '', reasoning: '',
        calls: [{ _tool: 'a' }, { _tool: 'b' }],
        dataFlow: [
          { from: { call: 0, path: 'r' }, to: { call: 1, path: 'in' } },
          { from: { call: 1, path: 'r' }, to: { call: 0, path: 'in' } },
        ],
      };
      // EXPECTED
      expect(validatePlanAcyclic(p)).toBe(false);
    });
  });

  describe('createPlanGenerator (factory)', () => {
    it('returns a generator object exposing generatePlan', () => {
      // SCENARIO: factory wiring
      // INPUT
      const gen = createPlanGenerator({ llm: stubLLM({}) });
      // EXPECTED
      expect(typeof gen.generatePlan).toBe('function');
    });

    it('parses LLM JSON response into GeneratedPlan', async () => {
      // SCENARIO: LLM returns a valid plan JSON
      // INPUT
      const llmPlan = {
        title: 'Fetch Items by City',
        description: 'Single fetch step',
        calls: [{ _tool: 'fetch', _outputPath: '†state.items', city: 'TestCity' }],
        dataFlow: [],
        reasoning: 'one tool covers the intent',
      };
      const gen = createPlanGenerator({ llm: stubLLM(llmPlan) });
      // EXPECTED
      const result = await gen.generatePlan(baseInputs);
      expect(result.title).toBe('Fetch Items by City');
      expect(result.calls).toHaveLength(1);
      expect(result.calls[0]?._tool).toBe('fetch');
    });

    it('passes jsonMode=true and a user message to llm.complete', async () => {
      // SCENARIO: F1 contract: jsonMode + manual JSON parse
      // INPUT
      const completeSpy = vi.fn(
        async (_req: LLMCompletionRequest): Promise<LLMCompletionResponse> => ({
          content: JSON.stringify({
            title: 'X', description: '', calls: [], dataFlow: [], reasoning: '',
          }),
          model: 'stub-1',
        }),
      );
      const gen = createPlanGenerator({ llm: { name: 'stub', complete: completeSpy } });
      // EXPECTED
      await gen.generatePlan(baseInputs);
      const callArg = completeSpy.mock.calls[0]?.[0];
      expect(callArg?.jsonMode).toBe(true);
      expect(callArg?.messages[0]?.role).toBe('user');
      expect(callArg?.messages[0]?.content).toContain('plan generator');
    });

    it('returns default empty plan when LLM throws', async () => {
      // SCENARIO: LLM provider failure
      // INPUT
      const gen = createPlanGenerator({ llm: failingLLM });
      // EXPECTED
      const result = await gen.generatePlan(baseInputs);
      expect(result.title).toBe('Empty Plan');
      expect(result.calls).toEqual([]);
      expect(result.reasoning).toContain('Failed');
    });

    it('returns default empty plan when LLM returns malformed JSON', async () => {
      // SCENARIO: LLM returns non-JSON content
      // INPUT
      const llm: LLMProvider = {
        name: 'broken-shape',
        async complete() { return { content: 'not json at all', model: 'stub-1' }; },
      };
      const gen = createPlanGenerator({ llm });
      // EXPECTED
      const result = await gen.generatePlan(baseInputs);
      expect(result.title).toBe('Empty Plan');
    });

    it('returns default empty plan when LLM returns JSON without title', async () => {
      // SCENARIO: shape narrowing rejects malformed plan
      // INPUT
      const gen = createPlanGenerator({ llm: stubLLM({ description: 'no title here' }) });
      // EXPECTED
      const result = await gen.generatePlan(baseInputs);
      expect(result.title).toBe('Empty Plan');
    });

    it('appends precedents message when historicalContext has successful precedents', async () => {
      // SCENARIO: format B - precedent message added as second user message
      // INPUT
      const completeSpy = vi.fn(
        async (_req: LLMCompletionRequest): Promise<LLMCompletionResponse> => ({
          content: JSON.stringify({ title: 'X', description: '', calls: [], dataFlow: [], reasoning: '' }),
          model: 'stub-1',
        }),
      );
      const inputs: GeneratePlanInputs = {
        ...baseInputs,
        historicalContext: {
          precedents: [
            {
              ref: 'r1',
              intent: { action: 'fetch', subject: 'items' },
              plan: { calls: ['fetch'] },
              success: true,
              iterations: 2,
              duration: 100,
            },
          ],
          stats: { totalRuns: 1, successRate: 1, avgIterations: 2, avgDuration: 100 },
          recommendations: { tools: [], avoidPatterns: [] },
        },
      };
      const gen = createPlanGenerator({ llm: { name: 'stub', complete: completeSpy } });
      // EXPECTED
      await gen.generatePlan(inputs);
      const callArg = completeSpy.mock.calls[0]?.[0];
      expect(callArg?.messages).toHaveLength(2);
      expect(callArg?.messages[1]?.content).toContain('Successful Precedents');
    });
  });
});
