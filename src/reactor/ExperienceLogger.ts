// src/reactor/ExperienceLogger.ts
// Source: ereal/reactor/src/reactor/ExperienceLogger.ts (434 lines).
// Verbatim copy of nine console.log-style observability functions.
//
// Reinterpretation note: not a writer - no ExperienceRepository injection.
// ExperienceRepository remains in the SPI as consumer-fillable; the producer
// of ExperienceRecord lives in the consumer adapter or in Reactor.execute()
// (Tasks 22-24), not here.
//
// Adjustments from source:
//   - HistoricalContext, EnrichedContext from '../types/idea-stats.js'
//     (was '../storage/idea-stats.js'); idea-stats types were created in T16.5.
//   - planCalls[i] guarded with optional chaining for noUncheckedIndexedAccess.

import type { RankedLesson } from './LessonsMerger.js';
import type {
  OutcomePrediction,
  HistoricalContext,
  EnrichedContext,
} from '../types/index.js';
import type { AppliedLessonRecord } from './LessonsIntegration.js';
import type { TraceEntry } from './Scenario.js';

// ──────────────────────────────────────────────────────────────────────────
// Logger Configuration
// ──────────────────────────────────────────────────────────────────────────

const SEPARATOR = '─'.repeat(60);
const SECTION_SEPARATOR = '═'.repeat(60);

// ──────────────────────────────────────────────────────────────────────────
// Phase 0: Precedents (R5: Retrieve)
// ──────────────────────────────────────────────────────────────────────────

export function logPhase0Precedents(
  enrichedContext: EnrichedContext,
  scenarioId: string,
): void {
  console.log('\n' + SECTION_SEPARATOR);
  console.log('  [Phase 0] PRECEDENTS LOADED (R5: Retrieve)');
  console.log(SECTION_SEPARATOR);
  console.log(`  Scenario ID: ${scenarioId}`);
  console.log(SEPARATOR);
  console.log(`  Total precedents: ${enrichedContext.precedents.length}`);
  console.log(`  Success rate: ${(enrichedContext.stats.successRate * 100).toFixed(1)}%`);
  console.log(`  Dominant actions: ${enrichedContext.stats.dominantActions.join(', ') || 'none'}`);

  if (enrichedContext.recommendations.warnings.length > 0) {
    console.log(SEPARATOR);
    console.log('  Warnings:');
    for (const warning of enrichedContext.recommendations.warnings) {
      console.log(`    - ${warning}`);
    }
  }

  if (enrichedContext.precedents.length > 0) {
    console.log(SEPARATOR);
    console.log('  Top Precedents:');
    for (const prec of enrichedContext.precedents.slice(0, 3)) {
      const status = prec.success ? 'SUCCESS' : 'FAILED';
      console.log(`    [${status}] ${prec.context.intent.action} ${prec.context.intent.subject}`);
      console.log(`           Iterations: ${prec.iterations}, Tools: ${prec.plan.calls.join(' -> ')}`);
    }
  }
  console.log(SECTION_SEPARATOR + '\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Phase 4.5: Lessons (R5: Retrieve)
// ──────────────────────────────────────────────────────────────────────────

export function logPhase45Lessons(
  lessons: RankedLesson[],
  historicalContext: HistoricalContext,
  scenarioId: string,
): void {
  console.log('\n' + SECTION_SEPARATOR);
  console.log('  [Phase 4.5] LESSONS LOADED (R5: Retrieve)');
  console.log(SECTION_SEPARATOR);
  console.log(`  Scenario ID: ${scenarioId}`);
  console.log(SEPARATOR);

  console.log('  Historical Statistics:');
  console.log(`    Total runs: ${historicalContext.stats.totalRuns}`);
  console.log(`    Success rate: ${(historicalContext.stats.successRate * 100).toFixed(1)}%`);
  console.log(`    Avg iterations: ${historicalContext.stats.avgIterations.toFixed(1)}`);
  console.log(`    Avg duration: ${historicalContext.stats.avgDuration.toFixed(0)}ms`);

  const replicate = lessons.filter((l) => l.lesson.classification === 'replicate');
  const avoid = lessons.filter((l) => l.lesson.classification === 'avoid');
  const contextDep = lessons.filter((l) => l.lesson.classification === 'context_dependent');
  const insufficient = lessons.filter((l) => l.lesson.classification === 'insufficient_data');

  console.log(SEPARATOR);
  console.log('  Lessons Breakdown:');
  console.log(`    Total: ${lessons.length}`);
  console.log(`    Replicate: ${replicate.length}`);
  console.log(`    Avoid: ${avoid.length}`);
  console.log(`    Context-dependent: ${contextDep.length}`);
  console.log(`    Insufficient data: ${insufficient.length}`);

  if (replicate.length > 0) {
    console.log(SEPARATOR);
    console.log('  Patterns to REPLICATE:');
    for (const l of replicate.slice(0, 5)) {
      console.log(`    [${(l.effectivenessScore * 100).toFixed(0)}%] ${l.lesson.description}`);
      console.log(`           Type: ${l.lesson.type ?? 'unknown'}, Source: ${l.source}`);
    }
  }

  if (avoid.length > 0) {
    console.log(SEPARATOR);
    console.log('  Patterns to AVOID:');
    for (const l of avoid.slice(0, 5)) {
      console.log(`    [${(l.effectivenessScore * 100).toFixed(0)}%] ${l.lesson.description}`);
      console.log(`           Type: ${l.lesson.type ?? 'unknown'}, Source: ${l.source}`);
    }
  }

  console.log(SECTION_SEPARATOR + '\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Phase 4.6: Tool Effectiveness (LLM-Driven Selection)
// ──────────────────────────────────────────────────────────────────────────

export interface ToolEffectivenessStats {
  total: number;
  highValue: number;
  stable: number;
  degrading: number;
  unreliable: number;
  promptInjected: boolean;
}

export function logPhase46ToolEffectiveness(
  stats: ToolEffectivenessStats,
  scenarioId: string,
): void {
  console.log('\n' + SECTION_SEPARATOR);
  console.log('  [Tool Effectiveness] LLM-DRIVEN SELECTION');
  console.log(SECTION_SEPARATOR);
  console.log(`  Scenario ID: ${scenarioId}`);
  console.log(SEPARATOR);

  console.log('  Tool Effectiveness Loaded:');
  console.log(`    Total tools: ${stats.total}`);
  console.log(`    High-value: ${stats.highValue}`);
  console.log(`    Stable: ${stats.stable}`);
  console.log(`    Degrading: ${stats.degrading}`);
  console.log(`    Unreliable: ${stats.unreliable}`);

  console.log(SEPARATOR);
  console.log(`  Prompt injected: ${stats.promptInjected ? 'Yes' : 'No'}`);
  console.log('  Impact: LLM uses effectiveness data for tool selection in Plan Generation');

  console.log(SECTION_SEPARATOR + '\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Phase 5: Plan Generation (R5: Reuse)
// ──────────────────────────────────────────────────────────────────────────

export function logPhase5PlanGeneration(
  planCalls: Array<{ _tool: string }>,
  planReasoning: string,
  appliedLessons: AppliedLessonRecord[],
  scenarioId: string,
): void {
  console.log('\n' + SECTION_SEPARATOR);
  console.log('  [Phase 5] PLAN GENERATED (R5: Reuse)');
  console.log(SECTION_SEPARATOR);
  console.log(`  Scenario ID: ${scenarioId}`);
  console.log(SEPARATOR);

  console.log(`  Plan steps: ${planCalls.length}`);
  console.log('  Tool sequence:');
  for (let i = 0; i < planCalls.length; i++) {
    console.log(`    ${i + 1}. ${planCalls[i]?._tool ?? 'unknown'}`);
  }

  console.log(SEPARATOR);
  const reasoning = planReasoning ?? '';
  console.log(`  Reasoning: ${reasoning.slice(0, 200)}${reasoning.length > 200 ? '...' : ''}`);

  if (appliedLessons.length > 0) {
    console.log(SEPARATOR);
    console.log('  Patterns Applied:');
    for (const al of appliedLessons) {
      console.log(`    [${al.influenceType}] ${al.lessonRef}`);
      console.log(`           ${al.influenceDescription}`);
    }
  }

  console.log(SECTION_SEPARATOR + '\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Phase 5.25: Prediction (R5: Predict)
// ──────────────────────────────────────────────────────────────────────────

export function logPhase525Prediction(
  prediction: OutcomePrediction,
  scenarioId: string,
): void {
  console.log('\n' + SECTION_SEPARATOR);
  console.log('  [Phase 5.25] OUTCOME PREDICTION (R5: Predict)');
  console.log(SECTION_SEPARATOR);
  console.log(`  Scenario ID: ${scenarioId}`);
  console.log(`  Prediction ID: ${prediction.predictionId}`);
  console.log(SEPARATOR);

  const successPct = (prediction.successProbability * 100).toFixed(1);
  const decision = prediction.decision.recommendation.toUpperCase();
  console.log(`  Success Probability: ${successPct}%`);
  console.log(`  Decision: ${decision}`);
  console.log(`  Decision Confidence: ${(prediction.decision.confidence * 100).toFixed(1)}%`);
  console.log(`  Rationale: ${prediction.decision.rationale}`);

  console.log(SEPARATOR);
  console.log('  Expected Iterations:');
  console.log(`    Minimum: ${prediction.expectedIterations.minimum}`);
  console.log(`    Expected: ${prediction.expectedIterations.expected}`);
  console.log(`    Maximum: ${prediction.expectedIterations.maximum}`);
  console.log(`    Confidence: ${(prediction.expectedIterations.confidence * 100).toFixed(1)}%`);

  if (prediction.risks.length > 0) {
    console.log(SEPARATOR);
    console.log(`  Identified Risks (${prediction.risks.length}):`);
    for (const risk of prediction.risks) {
      const prob = (risk.probability * 100).toFixed(0);
      console.log(`    [${risk.severity.toUpperCase()}] ${risk.type} (${prob}%)`);
      console.log(`           ${risk.description}`);
      if (risk.mitigation) {
        console.log(`           Mitigation: ${risk.mitigation.description}`);
      }
      console.log(`           Affected calls: ${risk.affectedCalls.join(', ') || 'all'}`);
    }
  }

  if (prediction.reasoning.factors.length > 0) {
    console.log(SEPARATOR);
    console.log('  Reasoning Factors:');
    for (const factor of prediction.reasoning.factors) {
      const influence = factor.influence === 'positive' ? '+' :
                        factor.influence === 'negative' ? '-' : '~';
      const weight = (factor.weight * 100).toFixed(0);
      console.log(`    [${influence}${weight}%] ${factor.name}`);
      console.log(`           ${factor.explanation}`);
    }
  }

  if (prediction.reasoning.analogies !== undefined && prediction.reasoning.analogies.length > 0) {
    console.log(SEPARATOR);
    console.log('  Historical Analogies:');
    for (const analogy of prediction.reasoning.analogies) {
      const sim = (analogy.similarity * 100).toFixed(0);
      console.log(`    [${analogy.outcome.toUpperCase()}] ${analogy.caseRef} (${sim}% similar)`);
      console.log(`           Relevant: ${analogy.relevantAspects.join(', ')}`);
    }
  }

  if (prediction.reasoning.assumptions.length > 0) {
    console.log(SEPARATOR);
    console.log('  Assumptions:');
    for (const assumption of prediction.reasoning.assumptions) {
      console.log(`    - ${assumption}`);
    }
  }

  console.log(SECTION_SEPARATOR + '\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Phase 6: Execution (R5: Revise)
// ──────────────────────────────────────────────────────────────────────────

export function logPhase6ExecutionSummary(
  trace: TraceEntry[],
  iterations: number,
  scenarioId: string,
): void {
  console.log('\n' + SECTION_SEPARATOR);
  console.log('  [Phase 6] EXECUTION COMPLETED (R5: Revise)');
  console.log(SECTION_SEPARATOR);
  console.log(`  Scenario ID: ${scenarioId}`);
  console.log(SEPARATOR);

  console.log(`  Total iterations: ${iterations}`);
  console.log(`  Tool calls: ${trace.length}`);

  const errors = trace.filter((t) => t.error);
  const successes = trace.filter((t) => !t.error);

  console.log(`  Successful: ${successes.length}`);
  console.log(`  Errors: ${errors.length}`);

  if (errors.length > 0) {
    console.log(SEPARATOR);
    console.log('  Errors encountered:');
    for (const err of errors) {
      console.log(`    [${err.tool}] ${err.error}`);
    }
  }

  console.log(SECTION_SEPARATOR + '\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Phase 8.5: Lessons Integration (R5: Retain)
// ──────────────────────────────────────────────────────────────────────────

export function logPhase85LessonsIntegration(
  applicationsRecorded: number,
  lessonsStored: number,
  outcomesEvaluated: boolean,
  scenarioSuccess: boolean,
  scenarioId: string,
): void {
  console.log('\n' + SECTION_SEPARATOR);
  console.log('  [Phase 8.5] LESSONS INTEGRATION (R5: Retain)');
  console.log(SECTION_SEPARATOR);
  console.log(`  Scenario ID: ${scenarioId}`);
  console.log(SEPARATOR);

  console.log(`  Applications recorded: ${applicationsRecorded}`);
  console.log(`  New lessons stored: ${lessonsStored}`);
  console.log(`  Outcomes evaluated: ${outcomesEvaluated ? 'Yes' : 'No'}`);
  console.log(`  Scenario success: ${scenarioSuccess ? 'SUCCESS' : 'FAILED'}`);

  console.log(SECTION_SEPARATOR + '\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Phase 8.6: Prediction Validation (R5: Retain)
// ──────────────────────────────────────────────────────────────────────────

export function logPhase86PredictionValidation(
  predictionId: string,
  predictedSuccess: number,
  actualSuccess: boolean,
  predictedIterations: number,
  actualIterations: number,
  iterationAccuracy: number,
  predictedRisksCount: number,
  risksRealized: string[],
  unexpectedRisks: string[],
  scenarioId: string,
): void {
  console.log('\n' + SECTION_SEPARATOR);
  console.log('  [Phase 8.6] PREDICTION VALIDATION (R5: Retain)');
  console.log(SECTION_SEPARATOR);
  console.log(`  Scenario ID: ${scenarioId}`);
  console.log(`  Prediction ID: ${predictionId}`);
  console.log(SEPARATOR);

  const predictedOutcome = predictedSuccess >= 0.5 ? 'SUCCESS' : 'FAILURE';
  const actualOutcome = actualSuccess ? 'SUCCESS' : 'FAILURE';
  const outcomeMatch = predictedOutcome === actualOutcome;

  console.log('  Outcome Comparison:');
  console.log(`    Predicted: ${predictedOutcome} (${(predictedSuccess * 100).toFixed(1)}%)`);
  console.log(`    Actual: ${actualOutcome}`);
  console.log(`    Match: ${outcomeMatch ? 'YES' : 'NO'}`);

  console.log(SEPARATOR);
  console.log('  Iteration Comparison:');
  console.log(`    Predicted: ${predictedIterations}`);
  console.log(`    Actual: ${actualIterations}`);
  console.log(`    Accuracy: ${(iterationAccuracy * 100).toFixed(1)}%`);

  console.log(SEPARATOR);
  console.log('  Risk Analysis:');
  console.log(`    Predicted risks: ${predictedRisksCount}`);
  console.log(`    Risks realized: ${risksRealized.length}`);
  console.log(`    Unexpected risks: ${unexpectedRisks.length}`);

  if (risksRealized.length > 0) {
    console.log(`    Realized types: ${risksRealized.join(', ')}`);
  }
  if (unexpectedRisks.length > 0) {
    console.log(`    Unexpected types: ${unexpectedRisks.join(', ')}`);
  }

  console.log(SEPARATOR);
  let quality = 'UNKNOWN';
  if (outcomeMatch && iterationAccuracy >= 0.8) {
    quality = 'EXCELLENT';
  } else if (outcomeMatch && iterationAccuracy >= 0.5) {
    quality = 'GOOD';
  } else if (outcomeMatch) {
    quality = 'FAIR';
  } else {
    quality = 'POOR';
  }
  console.log(`  Prediction Quality: ${quality}`);

  console.log(SECTION_SEPARATOR + '\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Summary
// ──────────────────────────────────────────────────────────────────────────

export function logExperienceSystemSummary(
  scenarioId: string,
  lessonsLoaded: number,
  predictionMade: boolean,
  predictionDecision: string | undefined,
  lessonsRecorded: number,
  predictionValidated: boolean,
): void {
  console.log('\n' + SECTION_SEPARATOR);
  console.log('  EXPERIENCE SYSTEM SUMMARY');
  console.log(SECTION_SEPARATOR);
  console.log(`  Scenario: ${scenarioId}`);
  console.log(SEPARATOR);
  console.log('  R5 Cycle Phases Completed:');
  console.log(`    [${lessonsLoaded > 0 ? 'X' : ' '}] Retrieve - ${lessonsLoaded} lessons loaded`);
  console.log(`    [${predictionMade ? 'X' : ' '}] Predict - Decision: ${predictionDecision ?? 'N/A'}`);
  console.log('    [X] Reuse - Plan generated');
  console.log('    [X] Revise - Execution completed');
  console.log(`    [${lessonsRecorded > 0 ? 'X' : ' '}] Retain - ${lessonsRecorded} applications recorded`);
  console.log(`    [${predictionValidated ? 'X' : ' '}] Validated - Prediction accuracy tracked`);
  console.log(SECTION_SEPARATOR + '\n');
}
