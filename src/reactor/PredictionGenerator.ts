// src/reactor/PredictionGenerator.ts
// F1 factory: createPredictionGenerator({ llm }) - LLM-driven outcome
// prediction. Source: ereal/reactor/src/reactor/PredictionGenerator.ts
//
// Adjustments from source:
//   - LLM call routed via core LLMProvider.complete (jsonMode + JSON.parse +
//     manual shape narrowing) instead of @augceo/agent's AgentRequest +
//     @augceo/schemistry Schema.
//   - ToolCall locally typed (Reactor.ts arrives in T21).
//   - prediction id via crypto.randomUUID() instead of nanoid.
//   - Pure helpers (deriveDecision, generateModificationSuggestions,
//     formatLessons, formatPlanCalls, shouldAbort, getAbortReason) preserved.

import { randomUUID } from 'node:crypto';
import type {
  LLMProvider,
  HistoricalContext,
  OutcomePrediction,
  ExpectedIterations,
  PredictedEffect,
  PredictedRisk,
  PredictionReasoning,
  DecisionSupport,
  PlanModification,
  InterpretedIntent,
} from '../types/index.js';
import type { RankedLesson } from './LessonsMerger.js';

// ToolCall mirrors the shape used inside the source's `./Reactor`.
// Will be re-exported (or imported) from Reactor.ts once T21 lands.
export interface ToolCall {
  _tool: string;
  [key: string]: unknown;
}

// Subset of CapabilityAssessment used by the prompt.
export interface CapabilityAssessment {
  explicit: string[];
  latent: string[];
  missing: string[];
  feasible: boolean;
}

// ──────────────────────────────────────────────────────────────────────────
// PredictionInputs (matches source)
// ──────────────────────────────────────────────────────────────────────────

export interface PredictionInputs {
  domain: string;
  precedents: { count: number; successRate: number; warnings: string[] };
  lessons: { replicate: RankedLesson[]; avoid: RankedLesson[]; contextDependent: RankedLesson[] };
  intent: InterpretedIntent;
  intentConfidence: number;
  capabilities: CapabilityAssessment;
  historical: HistoricalContext;
  plan: { calls: ToolCall[]; reasoning: string; appliedPatterns?: string[] };
}

// ──────────────────────────────────────────────────────────────────────────
// Decision thresholds + helpers
// ──────────────────────────────────────────────────────────────────────────

const DECISION_THRESHOLDS = {
  PROCEED: 0.75,
  CAUTION: 0.50,
  MODIFY: 0.25,
};

export function deriveDecision(
  successProbability: number,
  risks: PredictedRisk[],
  reasoning: PredictionReasoning,
): DecisionSupport {
  let recommendation: DecisionSupport['recommendation'];
  let rationale: string;

  if (successProbability >= DECISION_THRESHOLDS.PROCEED) {
    recommendation = 'proceed';
    rationale = `High success probability (${(successProbability * 100).toFixed(0)}%). Plan looks solid.`;
  } else if (successProbability >= DECISION_THRESHOLDS.CAUTION) {
    recommendation = 'caution';
    rationale = `Moderate success probability (${(successProbability * 100).toFixed(0)}%). Proceed with awareness of risks.`;
  } else if (successProbability >= DECISION_THRESHOLDS.MODIFY) {
    recommendation = 'modify';
    rationale = `Low success probability (${(successProbability * 100).toFixed(0)}%). Consider plan modifications.`;
  } else {
    recommendation = 'abort';
    rationale = `Very low success probability (${(successProbability * 100).toFixed(0)}%). Recommend not executing.`;
  }

  const risksArray = Array.isArray(risks) ? risks : [];
  const criticalRisks = risksArray.filter((r) => r.severity === 'critical' || r.severity === 'high');
  if (criticalRisks.length > 0) {
    rationale += ` Found ${criticalRisks.length} high/critical risks.`;
  }

  let confidence = successProbability;
  const negativeWeight = (reasoning.factors ?? [])
    .filter((f) => f.influence === 'negative')
    .reduce((sum, f) => sum + f.weight, 0);
  confidence -= negativeWeight * 0.3;

  const criticalCount = risksArray.filter((r) => r.severity === 'critical').length;
  confidence -= criticalCount * 0.15;

  confidence = Math.max(0, Math.min(1, confidence));

  const result: DecisionSupport = { recommendation, confidence, rationale };

  if (recommendation === 'modify') {
    result.modifications = generateModificationSuggestions(risks);
  }
  if (recommendation === 'abort') {
    result.alternatives = [
      { description: 'Retry with simplified plan', estimatedSuccessProbability: successProbability + 0.2 },
      { description: 'Request additional context/constraints', estimatedSuccessProbability: successProbability + 0.3 },
    ];
  }

  return result;
}

export function generateModificationSuggestions(risks: PredictedRisk[]): PlanModification[] {
  const modifications: PlanModification[] = [];
  for (const risk of risks) {
    if (risk.mitigation) {
      modifications.push({
        type: 'modify_params',
        targetIndex: risk.affectedCalls[0],
        description: risk.mitigation.description,
        expectedImprovement: risk.probability * 0.5,
      });
    }
  }
  return modifications;
}

// ──────────────────────────────────────────────────────────────────────────
// Pure helpers (shouldAbort, getAbortReason, prompt formatters)
// ──────────────────────────────────────────────────────────────────────────

export function shouldAbort(prediction: OutcomePrediction): boolean {
  return prediction.decision.recommendation === 'abort';
}

export function getAbortReason(prediction: OutcomePrediction): string {
  return `Prediction recommends abort: ${prediction.decision.rationale}`;
}

function formatLessons(lessons: PredictionInputs['lessons']): string {
  const lines: string[] = [];
  if (lessons.replicate.length > 0) {
    lines.push('### Patterns to REPLICATE (proven successful):');
    for (const l of lessons.replicate.slice(0, 5)) {
      lines.push(`- ${l.lesson.description} (effectiveness: ${(l.effectivenessScore * 100).toFixed(0)}%)`);
    }
  }
  if (lessons.avoid.length > 0) {
    lines.push('\n### Patterns to AVOID (proven problematic):');
    for (const l of lessons.avoid.slice(0, 5)) {
      lines.push(`- ${l.lesson.description} (failure rate: ${((1 - l.effectivenessScore) * 100).toFixed(0)}%)`);
    }
  }
  if (lessons.contextDependent.length > 0) {
    lines.push('\n### Context-dependent patterns:');
    for (const l of lessons.contextDependent.slice(0, 3)) {
      lines.push(`- ${l.lesson.description}`);
    }
  }
  return lines.length > 0 ? lines.join('\n') : 'No historical patterns available.';
}

function formatPlanCalls(calls: ToolCall[]): string {
  return calls
    .map((call, i) => `${i + 1}. ${call._tool}(${JSON.stringify(call, null, 2)})`)
    .join('\n');
}

function buildPrompt(inputs: PredictionInputs): string {
  return `You are predicting the outcome of a proposed execution Plan.
Your role is to act as a World Model, forecasting what will happen if this plan is executed.

## Context
Domain: ${inputs.domain}
Intent: ${inputs.intent.action} ${inputs.intent.subject}
Intent confidence: ${(inputs.intentConfidence * 100).toFixed(0)}%

## Constraints
${JSON.stringify(inputs.intent.constraints, null, 2)}

## Historical Patterns
${formatLessons(inputs.lessons)}

## Historical Statistics
- Similar runs: ${inputs.historical.stats.totalRuns}
- Success rate: ${(inputs.historical.stats.successRate * 100).toFixed(0)}%
- Average iterations: ${inputs.historical.stats.avgIterations.toFixed(1)}

## Precedent Warnings
${inputs.precedents.warnings.length > 0 ? inputs.precedents.warnings.join('\n') : 'None'}

## Capability Assessment
- Explicit capabilities: ${inputs.capabilities.explicit.join(', ') || 'none'}
- Latent capabilities: ${inputs.capabilities.latent.join(', ') || 'none'}
- Missing capabilities: ${inputs.capabilities.missing.join(', ') || 'none'}
- Feasible: ${inputs.capabilities.feasible}

## Proposed Plan
${formatPlanCalls(inputs.plan.calls)}

Plan reasoning: ${inputs.plan.reasoning}
${inputs.plan.appliedPatterns?.length ? `Applied patterns: ${inputs.plan.appliedPatterns.join(', ')}` : ''}

## Your Task
Return JSON with shape: { successProbability: number, expectedIterations: { minimum, expected, maximum, confidence }, predictedEffects?: [], risks: [{ type, description, probability, severity, affectedCalls, mitigation? }], reasoning: { summary, factors: [], analogies?: [], assumptions: [] } }`;
}

function createDefaultPrediction(scenarioRef: string, planRef: string): OutcomePrediction {
  return {
    predictionId: `pred_${randomUUID()}`,
    scenarioRef,
    planRef,
    successProbability: 0.5,
    expectedIterations: { minimum: 1, expected: 3, maximum: 10, confidence: 0.3 },
    predictedEffects: [],
    risks: [
      {
        type: 'capability_gap',
        description: 'Prediction generation failed, outcome uncertain',
        probability: 0.5,
        severity: 'medium',
        affectedCalls: [],
      },
    ],
    decision: {
      recommendation: 'caution',
      confidence: 0.3,
      rationale: 'Prediction generation failed. Proceeding with caution.',
    },
    reasoning: {
      summary: 'Unable to generate detailed prediction.',
      factors: [],
      analogies: [],
      assumptions: ['LLM prediction failed, using defaults'],
    },
    predictedAt: new Date().toISOString(),
  };
}

// ──────────────────────────────────────────────────────────────────────────
// Factory
// ──────────────────────────────────────────────────────────────────────────

export interface PredictionGeneratorDeps {
  llm: LLMProvider;
}

interface RawPrediction {
  successProbability?: number;
  expectedIterations?: ExpectedIterations;
  predictedEffects?: PredictedEffect[];
  risks?: PredictedRisk[];
  reasoning?: PredictionReasoning;
}

export function createPredictionGenerator(deps: PredictionGeneratorDeps) {
  const { llm } = deps;

  return {
    async generatePrediction(
      inputs: PredictionInputs,
      scenarioRef: string,
      planRef: string,
    ): Promise<OutcomePrediction> {
      const prompt = buildPrompt(inputs);

      let parsed: RawPrediction | null = null;
      try {
        const response = await llm.complete({
          messages: [{ role: 'user', content: prompt }],
          jsonMode: true,
        });
        parsed = JSON.parse(response.content) as RawPrediction;
      } catch (error) {
        console.error('[PredictionGenerator] LLM call or JSON parse failed:', error);
      }

      if (parsed === null || typeof parsed.successProbability !== 'number') {
        return createDefaultPrediction(scenarioRef, planRef);
      }

      const decision = deriveDecision(
        parsed.successProbability,
        parsed.risks ?? [],
        parsed.reasoning ?? { summary: '', factors: [], assumptions: [] },
      );

      return {
        predictionId: `pred_${randomUUID()}`,
        scenarioRef,
        planRef,
        successProbability: parsed.successProbability,
        expectedIterations: parsed.expectedIterations ?? { minimum: 1, expected: 1, maximum: 5, confidence: 0.5 },
        predictedEffects: parsed.predictedEffects ?? [],
        risks: parsed.risks ?? [],
        decision,
        reasoning: parsed.reasoning ?? { summary: '', factors: [], assumptions: [] },
        predictedAt: new Date().toISOString(),
      };
    },
  };
}

export type PredictionGenerator = ReturnType<typeof createPredictionGenerator>;
