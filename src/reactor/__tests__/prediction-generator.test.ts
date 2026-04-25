// src/reactor/__tests__/prediction-generator.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import {
  createPredictionGenerator,
  deriveDecision,
  shouldAbort,
  getAbortReason,
  type PredictionInputs,
  type ToolCall,
  type CapabilityAssessment,
} from '../PredictionGenerator.js';
import type {
  LLMProvider,
  PredictedRisk,
  PredictionReasoning,
  HistoricalContext,
  InterpretedIntent,
  OutcomePrediction,
} from '../../types/index.js';

const stubReasoning: PredictionReasoning = { summary: '', factors: [], assumptions: [] };

const stubLLM = (response: unknown): LLMProvider => ({
  name: 'stub',
  async complete() {
    return { content: JSON.stringify(response), model: 'stub-1' };
  },
});

const failingLLM: LLMProvider = {
  name: 'broken',
  async complete() { throw new Error('llm down'); },
};

const baseHistorical: HistoricalContext = {
  precedents: [],
  stats: { totalRuns: 10, successRate: 0.8, avgIterations: 3, avgDuration: 1000 },
  recommendations: { tools: [], avoidPatterns: [] },
};

const baseIntent: InterpretedIntent = {
  action: 'fetch',
  subject: 'vacancies',
  constraints: {},
  domain: 'hhru',
  reasoning: 'test stub',
  confidence: 0.9,
};

const baseCapabilities: CapabilityAssessment = {
  explicit: ['fetch'],
  latent: [],
  missing: [],
  feasible: true,
};

const baseInputs: PredictionInputs = {
  domain: 'hhru',
  precedents: { count: 5, successRate: 0.8, warnings: [] },
  lessons: { replicate: [], avoid: [], contextDependent: [] },
  intent: baseIntent,
  intentConfidence: 0.9,
  capabilities: baseCapabilities,
  historical: baseHistorical,
  plan: {
    calls: [{ _tool: 'fetch', url: 'http://example.com' } as ToolCall],
    reasoning: 'happy path',
  },
};

describe('PredictionGenerator', () => {
  describe('deriveDecision (pure)', () => {
    it('proceed at >=0.75 successProbability', () => {
      // SCENARIO: very high probability
      const d = deriveDecision(0.9, [], stubReasoning);
      expect(d.recommendation).toBe('proceed');
    });

    it('caution at 0.50-0.74', () => {
      // SCENARIO: medium probability
      const d = deriveDecision(0.6, [], stubReasoning);
      expect(d.recommendation).toBe('caution');
    });

    it('modify at 0.25-0.49 and includes modifications when risks have mitigation', () => {
      // SCENARIO: low probability + 1 mitigatable risk
      const risks: PredictedRisk[] = [
        {
          type: 'tool_failure', description: 'flaky', probability: 0.5, severity: 'high',
          affectedCalls: [0], mitigation: { action: 'retry', description: 'retry on 5xx' },
        },
      ];
      const d = deriveDecision(0.3, risks, stubReasoning);
      expect(d.recommendation).toBe('modify');
      expect(d.modifications).toBeDefined();
      expect(d.modifications?.length).toBe(1);
    });

    it('abort at <0.25 and includes alternatives', () => {
      // SCENARIO: very low probability
      const d = deriveDecision(0.1, [], stubReasoning);
      expect(d.recommendation).toBe('abort');
      expect(d.alternatives).toBeDefined();
      expect(d.alternatives?.length).toBe(2);
    });

    it('confidence penalised by negative factors and critical risks', () => {
      // SCENARIO: 0.6 base, two critical risks (-0.30) and a 0.5-weight negative factor (-0.15)
      const risks: PredictedRisk[] = [
        { type: 'tool_failure', description: 'a', probability: 0.5, severity: 'critical', affectedCalls: [] },
        { type: 'timeout', description: 'b', probability: 0.5, severity: 'critical', affectedCalls: [] },
      ];
      const reasoning: PredictionReasoning = {
        summary: '',
        factors: [{ name: 'unknown', influence: 'negative', weight: 0.5, explanation: '' }],
        assumptions: [],
      };
      const d = deriveDecision(0.6, risks, reasoning);
      // EXPECTED: base 0.6 - (negative * 0.3 = 0.15) - (2 critical * 0.15 = 0.30) = 0.15
      expect(d.confidence).toBeCloseTo(0.15, 5);
    });
  });

  describe('shouldAbort + getAbortReason (pure)', () => {
    it('shouldAbort returns true only for abort decisions', () => {
      // SCENARIO + EXPECTED
      const make = (rec: 'proceed' | 'abort'): OutcomePrediction => ({
        predictionId: 'p1', scenarioRef: 's', planRef: 'pl',
        successProbability: 0, expectedIterations: { minimum: 1, expected: 1, maximum: 1, confidence: 0 },
        predictedEffects: [], risks: [],
        decision: { recommendation: rec, confidence: 0, rationale: 'test' },
        reasoning: stubReasoning, predictedAt: '2026-01-01',
      });
      expect(shouldAbort(make('abort'))).toBe(true);
      expect(shouldAbort(make('proceed'))).toBe(false);
    });

    it('getAbortReason returns text containing the rationale', () => {
      // SCENARIO + EXPECTED
      const p: OutcomePrediction = {
        predictionId: 'p1', scenarioRef: 's', planRef: 'pl',
        successProbability: 0, expectedIterations: { minimum: 1, expected: 1, maximum: 1, confidence: 0 },
        predictedEffects: [], risks: [],
        decision: { recommendation: 'abort', confidence: 0, rationale: 'too risky' },
        reasoning: stubReasoning, predictedAt: '2026-01-01',
      };
      expect(getAbortReason(p)).toContain('too risky');
    });
  });

  describe('generatePrediction (factory)', () => {
    it('parses LLM JSON and derives decision', async () => {
      // SCENARIO: stub LLM returns proceed-shaped JSON
      // INPUT
      const llm = stubLLM({
        successProbability: 0.85,
        expectedIterations: { minimum: 1, expected: 2, maximum: 4, confidence: 0.8 },
        risks: [],
        reasoning: { summary: 'looks good', factors: [], assumptions: [] },
      });
      const gen = createPredictionGenerator({ llm });
      // EXPECTED
      const out = await gen.generatePrediction(baseInputs, 'scenario-1', 'plan-1');
      expect(out.successProbability).toBe(0.85);
      expect(out.decision.recommendation).toBe('proceed');
      expect(out.scenarioRef).toBe('scenario-1');
      expect(out.predictionId).toMatch(/^pred_/);
    });

    it('returns default prediction when LLM throws', async () => {
      // SCENARIO: LLM call throws
      // INPUT
      const gen = createPredictionGenerator({ llm: failingLLM });
      // EXPECTED
      const out = await gen.generatePrediction(baseInputs, 'scenario-1', 'plan-1');
      expect(out.successProbability).toBe(0.5);
      expect(out.decision.recommendation).toBe('caution');
      expect(out.reasoning.assumptions).toContain('LLM prediction failed, using defaults');
    });

    it('returns default prediction when LLM returns invalid JSON', async () => {
      // SCENARIO: LLM returns garbage
      // INPUT
      const llm: LLMProvider = {
        name: 'garbage',
        async complete() { return { content: 'not json {', model: 'x' }; },
      };
      const gen = createPredictionGenerator({ llm });
      // EXPECTED
      const out = await gen.generatePrediction(baseInputs, 'scenario-1', 'plan-1');
      expect(out.successProbability).toBe(0.5);
    });

    it('returns default prediction when LLM JSON lacks successProbability', async () => {
      // SCENARIO: LLM returns shape-mismatched JSON
      // INPUT
      const llm = stubLLM({ unrelated: true });
      const gen = createPredictionGenerator({ llm });
      // EXPECTED
      const out = await gen.generatePrediction(baseInputs, 'scenario-1', 'plan-1');
      expect(out.successProbability).toBe(0.5);
    });
  });
});
