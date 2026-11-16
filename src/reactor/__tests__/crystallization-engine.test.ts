// src/reactor/__tests__/crystallization-engine.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import {
  CrystallizationEngine,
  CrystallizationSpiNotImplementedError,
} from '../CrystallizationEngine.js';
import type { ToolEffectiveness, ToolMetrics } from '../../types/index.js';
import { DEFAULT_CRYSTALLIZATION_THRESHOLDS } from '../../types/index.js';

const baseEff = (overrides: Partial<ToolEffectiveness> & Pick<ToolEffectiveness, 'classification'>): ToolEffectiveness => ({
  toolRef: overrides.toolRef ?? 'hhru:fetch:1',
  domain: overrides.domain ?? 'hhru',
  capabilityName: overrides.capabilityName ?? 'fetch',
  successRate: overrides.successRate ?? 0.8,
  consistencyScore: overrides.consistencyScore ?? 0.8,
  avgDuration: overrides.avgDuration ?? 100,
  totalExecutions: overrides.totalExecutions ?? 10,
  classification: overrides.classification,
  crystallizationScore: overrides.crystallizationScore ?? 0.8,
  recommendedLevel: overrides.recommendedLevel ?? 'L2_learned',
});

describe('CrystallizationEngine', () => {
  const engine = new CrystallizationEngine();

  describe('calculateScore (pure)', () => {
    it('weights successRate 0.5, consistency 0.3, recency 0.2', () => {
      // SCENARIO: known weights
      // INPUT
      const score = engine.calculateScore({ successRate: 1.0, consistencyScore: 1.0, recencyWeight: 1.0 });
      // EXPECTED: 0.5 + 0.3 + 0.2 = 1.0
      expect(score).toBeCloseTo(1.0, 5);

      const half = engine.calculateScore({ successRate: 0.5, consistencyScore: 0.5, recencyWeight: 0.5 });
      expect(half).toBeCloseTo(0.5, 5);
    });
  });

  describe('classify (pure)', () => {
    it('returns unreliable for successRate < 0.5', () => {
      const m = { successRate: 0.4, totalExecutions: 100, consistencyScore: 0.9 } as ToolMetrics;
      expect(engine.classify(m)).toBe('unreliable');
    });

    it('returns high_value for successRate >= 0.9 AND >= 20 executions', () => {
      const m = { successRate: 0.95, totalExecutions: 25, consistencyScore: 0.9 } as ToolMetrics;
      expect(engine.classify(m)).toBe('high_value');
    });

    it('returns degrading for low consistency', () => {
      const m = { successRate: 0.7, totalExecutions: 10, consistencyScore: 0.3 } as ToolMetrics;
      expect(engine.classify(m)).toBe('degrading');
    });

    it('returns stable as default', () => {
      const m = { successRate: 0.7, totalExecutions: 10, consistencyScore: 0.8 } as ToolMetrics;
      expect(engine.classify(m)).toBe('stable');
    });
  });

  describe('evaluateLevel (pure)', () => {
    it('promotes L2_learned -> L1_explicit when successRate >= 0.9 AND >= 20 execs', () => {
      // SCENARIO: high-value tool ready for L1
      // INPUT
      const e = baseEff({
        classification: 'high_value', successRate: 0.95, totalExecutions: 30,
        consistencyScore: 0.9, avgDuration: 100,
      });
      // EXPECTED
      const r = engine.evaluateLevel(e);
      expect(r.recommendedLevel).toBe('L1_explicit');
      expect(r.activityTemplate).toBeDefined();
      expect(r.activityTemplate).toContain('fetch Activity');
    });

    it('promotes L3_latent -> L2_learned when thresholds met', () => {
      // SCENARIO: degrading -> L3, but actually high enough metrics for L2
      // INPUT: classification 'degrading' maps to L3_latent
      const e = baseEff({
        classification: 'degrading', successRate: 0.75, totalExecutions: 10,
        consistencyScore: 0.6, avgDuration: 200,
      });
      // EXPECTED
      const r = engine.evaluateLevel(e);
      expect(r.recommendedLevel).toBe('L2_learned');
      expect(r.activityTemplate).toBeUndefined();
    });

    it('demotes when successRate < 0.5 AND >= 5 execs', () => {
      // SCENARIO: low success
      // INPUT
      const e = baseEff({
        classification: 'stable', successRate: 0.3, totalExecutions: 10,
        consistencyScore: 0.5, avgDuration: 100,
      });
      // EXPECTED
      const r = engine.evaluateLevel(e);
      expect(r.recommendedLevel).toBe('L3_latent');
      expect(r.reasoning).toContain('Low effectiveness');
    });

    it('returns no-change when nothing matches', () => {
      // SCENARIO: middling tool, neither promote nor demote
      // INPUT
      const e = baseEff({
        classification: 'stable', successRate: 0.6, totalExecutions: 3,
        consistencyScore: 0.8, avgDuration: 100,
      });
      // EXPECTED
      const r = engine.evaluateLevel(e);
      expect(r.recommendedLevel).toBe(r.currentLevel);
      expect(r.reasoning).toContain('Insufficient data');
    });
  });

  describe('generateActivityTemplate (pure)', () => {
    it('produces compilable-looking TS with the tool ref and PascalCase capability', () => {
      // SCENARIO + INPUT
      const tpl = engine.generateActivityTemplate('hhru:score-vacancy:1', 'score-vacancy');
      // EXPECTED
      expect(tpl).toContain('hhru:score-vacancy:1');
      expect(tpl).toContain('ScoreVacancyInput');
      expect(tpl).toContain('ScoreVacancyOutput');
      // New template exports the Activity directly (consumer wires it via adapter.activities)
      expect(tpl).toContain('export const score-vacancyActivity: Activity');
      expect(tpl).toContain("import type { Activity } from '@dkolosovsky/reactor-core'");
    });
  });

  describe('thresholds', () => {
    it('uses defaults when none provided', () => {
      // SCENARIO + INPUT
      const e = new CrystallizationEngine();
      // EXPECTED: known default behavior - stable + 0.91 success + 20 execs == promote to L1
      const eff = baseEff({ classification: 'stable', successRate: 0.91, totalExecutions: 20, consistencyScore: 0.9, avgDuration: 100 });
      expect(e.evaluateLevel(eff).recommendedLevel).toBe('L1_explicit');
      // Sanity: defaults match exported constant
      expect(DEFAULT_CRYSTALLIZATION_THRESHOLDS.l1SuccessRate).toBe(0.9);
    });

    it('honours custom thresholds (raise l1SuccessRate to 0.95)', () => {
      // SCENARIO + INPUT
      const e = new CrystallizationEngine({ thresholds: { l1SuccessRate: 0.95 } });
      const eff = baseEff({ classification: 'stable', successRate: 0.91, totalExecutions: 20, consistencyScore: 0.9, avgDuration: 100 });
      // EXPECTED: same input no longer reaches L1
      expect(e.evaluateLevel(eff).recommendedLevel).not.toBe('L1_explicit');
    });
  });

  describe('storage-bound methods', () => {
    it('evaluateDomainTools throws CrystallizationSpiNotImplementedError without tools', async () => {
      // SCENARIO: pure-mode engine
      // INPUT
      const e = new CrystallizationEngine();
      // EXPECTED
      await expect(e.evaluateDomainTools('hhru')).rejects.toBeInstanceOf(CrystallizationSpiNotImplementedError);
    });

    it('updateClassification throws even when tools repo provided (SPI is incomplete)', async () => {
      // SCENARIO: tools is provided but the methods on it (getEffectiveness etc.) are not part of core ToolsRepository
      // INPUT
      const e = new CrystallizationEngine({
        tools: { list: async () => [], get: async () => null, upsert: async () => {} },
      });
      // EXPECTED
      await expect(e.updateClassification('x')).rejects.toBeInstanceOf(CrystallizationSpiNotImplementedError);
    });
  });
});
