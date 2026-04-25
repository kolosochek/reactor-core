// src/reactor/CrystallizationEngine.ts
// Source: ereal/reactor/src/reactor/CrystallizationEngine.ts (374 lines).
// Class shape preserved (one of the few source files that IS a class).
//
// Port adjustments:
//   - Constructor takes optional { tools?: ToolsRepository, thresholds?
//     Partial<CrystallizationThresholds> }. Source's `ToolsService` becomes
//     core's ToolsRepository; default value is null (consumer-supplied).
//   - Source's singleton `crystallizationEngine = new CrystallizationEngine()`
//     dropped - consumers construct their own.
//   - evaluateDomainTools and updateClassification require ToolsRepository
//     methods (getPromotionCandidates, getEffectiveness, updateToolStatus)
//     that are NOT in the current core SPI. They are stubbed and throw
//     `CrystallizationSpiNotImplementedError`; extending the SPI is a Plan B
//     follow-up. The pure methods (calculateScore, evaluateLevel, classify,
//     generateActivityTemplate) work in core.
//   - statusToLevel + buildReasoning preserved verbatim.

import type {
  ToolsRepository,
  ToolMetrics,
  ToolClassification,
  CrystallizationLevel,
  CrystallizationRecommendation,
  CrystallizationThresholds,
  ToolEffectiveness,
} from '../types/index.js';
import { DEFAULT_CRYSTALLIZATION_THRESHOLDS } from '../types/index.js';

export class CrystallizationSpiNotImplementedError extends Error {
  constructor(method: string) {
    super(
      `${method} requires a richer ToolsRepository SPI (getPromotionCandidates / getEffectiveness / updateToolStatus). ` +
      `Use the pure methods or extend ToolsRepository in your adapter.`,
    );
    this.name = 'CrystallizationSpiNotImplementedError';
  }
}

export interface CrystallizationEngineOptions {
  tools?: ToolsRepository;
  thresholds?: Partial<CrystallizationThresholds>;
}

export class CrystallizationEngine {
  private readonly tools: ToolsRepository | null;
  private readonly thresholds: CrystallizationThresholds;

  constructor(options: CrystallizationEngineOptions = {}) {
    this.tools = options.tools ?? null;
    this.thresholds = { ...DEFAULT_CRYSTALLIZATION_THRESHOLDS, ...options.thresholds };
  }

  // ──────────────────────────────────────────────────────────────────────
  // Pure methods
  // ──────────────────────────────────────────────────────────────────────

  calculateScore(
    metrics: { successRate: number; consistencyScore: number; recencyWeight: number },
  ): number {
    const weights = { success: 0.5, consistency: 0.3, recency: 0.2 };
    return (
      metrics.successRate * weights.success +
      metrics.consistencyScore * weights.consistency +
      metrics.recencyWeight * weights.recency
    );
  }

  evaluateLevel(effectiveness: ToolEffectiveness): CrystallizationRecommendation {
    const t = this.thresholds;
    const score = this.calculateScore({
      successRate: effectiveness.successRate,
      consistencyScore: effectiveness.consistencyScore,
      recencyWeight: 1,
    });

    const currentLevel = this.statusToLevel(effectiveness.classification);

    if (
      currentLevel === 'L2_learned' &&
      effectiveness.successRate >= t.l1SuccessRate &&
      effectiveness.totalExecutions >= t.l1MinExecutions
    ) {
      return {
        toolRef: effectiveness.toolRef,
        currentLevel,
        recommendedLevel: 'L1_explicit',
        confidence: score,
        reasoning: this.buildReasoning('L1', effectiveness),
        activityTemplate: this.generateActivityTemplate(
          effectiveness.toolRef,
          effectiveness.capabilityName,
        ),
      };
    }

    if (
      currentLevel === 'L3_latent' &&
      effectiveness.successRate >= t.minSuccessRate &&
      effectiveness.totalExecutions >= t.minExecutions &&
      effectiveness.avgDuration <= t.maxAvgLatency
    ) {
      return {
        toolRef: effectiveness.toolRef,
        currentLevel,
        recommendedLevel: 'L2_learned',
        confidence: score,
        reasoning: this.buildReasoning('L2', effectiveness),
      };
    }

    if (effectiveness.successRate < 0.5 && effectiveness.totalExecutions >= 5) {
      return {
        toolRef: effectiveness.toolRef,
        currentLevel,
        recommendedLevel: 'L3_latent',
        confidence: 1 - score,
        reasoning:
          `Low effectiveness (${(effectiveness.successRate * 100).toFixed(0)}% success rate). ` +
          'Consider deprecating or regenerating this tool.',
      };
    }

    return {
      toolRef: effectiveness.toolRef,
      currentLevel,
      recommendedLevel: currentLevel,
      confidence: score,
      reasoning: 'Insufficient data for promotion. Continue monitoring.',
    };
  }

  classify(metrics: Pick<ToolMetrics, 'successRate' | 'totalExecutions' | 'consistencyScore'>): ToolClassification {
    if (metrics.successRate < 0.5) return 'unreliable';
    if (metrics.successRate >= 0.9 && metrics.totalExecutions >= 20) return 'high_value';
    if ((metrics.consistencyScore ?? 1) < 0.5) return 'degrading';
    return 'stable';
  }

  generateActivityTemplate(toolRef: string, capabilityName: string): string {
    const pascalName = capabilityName
      .split(/[-_]/)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join('');

    return `/**
 * ${capabilityName} Activity
 *
 * Auto-generated from tool crystallization.
 * Tool ref: ${toolRef}
 *
 * This tool has demonstrated high effectiveness (>90% success rate)
 * across 20+ executions and is recommended for Activity implementation.
 *
 * TODO: Implement deterministic logic to replace latent execution
 */
import { Activity } from '@augceo/agent';

interface ${pascalName}Input {
  // TODO: Define input parameters based on tool schema
  [key: string]: unknown;
}

interface ${pascalName}Output {
  // TODO: Define output structure based on tool schema
  [key: string]: unknown;
}

async function ${capabilityName}Activity(
  params: ${pascalName}Input
): Promise<${pascalName}Output> {
  // TODO: Replace latent execution with explicit implementation
  throw new Error('Not implemented - replace latent execution with explicit logic');
}

Activity.register('${capabilityName}', ${capabilityName}Activity);

export { ${capabilityName}Activity };
`;
  }

  // ──────────────────────────────────────────────────────────────────────
  // Storage-bound methods (require richer SPI - throw until extended)
  // ──────────────────────────────────────────────────────────────────────

  async evaluateDomainTools(_domain: string): Promise<CrystallizationRecommendation[]> {
    if (this.tools === null) {
      throw new CrystallizationSpiNotImplementedError('evaluateDomainTools');
    }
    throw new CrystallizationSpiNotImplementedError('evaluateDomainTools');
  }

  async updateClassification(_toolRef: string): Promise<void> {
    if (this.tools === null) {
      throw new CrystallizationSpiNotImplementedError('updateClassification');
    }
    throw new CrystallizationSpiNotImplementedError('updateClassification');
  }

  // ──────────────────────────────────────────────────────────────────────
  // Private helpers
  // ──────────────────────────────────────────────────────────────────────

  private statusToLevel(classification: ToolClassification): CrystallizationLevel {
    switch (classification) {
      case 'high_value':
      case 'stable':
        return 'L2_learned';
      case 'degrading':
      case 'unreliable':
      default:
        return 'L3_latent';
    }
  }

  private buildReasoning(targetLevel: 'L1' | 'L2', effectiveness: ToolEffectiveness): string {
    const successPct = (effectiveness.successRate * 100).toFixed(0);
    const avgMs = effectiveness.avgDuration.toFixed(0);

    if (targetLevel === 'L1') {
      return (
        `High effectiveness demonstrated: ${successPct}% success rate across ` +
        `${effectiveness.totalExecutions} executions with ${avgMs}ms average latency. ` +
        'Consider implementing as Activity for deterministic execution.'
      );
    }

    return (
      `Stable performance: ${successPct}% success rate across ` +
      `${effectiveness.totalExecutions} executions with ${avgMs}ms average latency. ` +
      'Promoting to L2 cache for persistence across sessions.'
    );
  }
}
