// src/reactor/InsightsAggregator.ts
// Source: ereal/reactor/src/reactor/InsightsAggregator.ts (142 lines).
// Verbatim with import path fixes and a guarded Map.get (noUncheckedIndexedAccess).

import type {
  PlanSnapshot,
  ScenarioLessons,
  ClassifiedFailure,
} from '../types/index.js';

export interface AggregatedInsights {
  successPatterns: string[];
  failurePatterns: string[];
  classifiedFailures: Map<string, ClassifiedFailure[]>;
  adjustments: NonNullable<ScenarioLessons['parameterAdjustments']>;
  totalLessons: number;
  confidenceEvolution?: {
    initial: number;
    final: number;
    trajectory: string;
  };
  reasoningShifts: string[];
  pivotPoints: string[];
}

function failureToString(f: string | ClassifiedFailure): string {
  return typeof f === 'string' ? f : `[${f.category}] ${f.pattern}`;
}

export function aggregateInsights(planHistory: PlanSnapshot[]): AggregatedInsights {
  const allSuccessPatterns: string[] = [];
  const allFailurePatterns: string[] = [];
  const classifiedFailures = new Map<string, ClassifiedFailure[]>();
  const allAdjustments: NonNullable<ScenarioLessons['parameterAdjustments']> = [];
  const allReasoningShifts: string[] = [];
  const allPivotPoints: string[] = [];

  let firstConfidence: ScenarioLessons['confidenceEvolution'] | undefined;
  let lastConfidence: ScenarioLessons['confidenceEvolution'] | undefined;

  for (const snap of planHistory) {
    if (snap.lessons === undefined) continue;
    const lessons = snap.lessons;

    allSuccessPatterns.push(...lessons.successPatterns);

    for (const f of lessons.failurePatterns) {
      allFailurePatterns.push(failureToString(f));
      if (typeof f !== 'string') {
        const category = f.category;
        const bucket = classifiedFailures.get(category) ?? [];
        bucket.push(f);
        classifiedFailures.set(category, bucket);
      }
    }

    if (lessons.parameterAdjustments !== undefined) {
      allAdjustments.push(...lessons.parameterAdjustments);
    }

    if (lessons.confidenceEvolution !== undefined) {
      if (firstConfidence === undefined) {
        firstConfidence = lessons.confidenceEvolution;
      }
      lastConfidence = lessons.confidenceEvolution;
    }

    if (lessons.reasoningEvolution !== undefined) {
      allReasoningShifts.push(...lessons.reasoningEvolution.shifts);
      if (lessons.reasoningEvolution.pivotPoints !== undefined) {
        allPivotPoints.push(...lessons.reasoningEvolution.pivotPoints);
      }
    }
  }

  const uniqueSuccess = [...new Set(allSuccessPatterns)];
  const uniqueFailure = [...new Set(allFailurePatterns)];
  const uniqueShifts = [...new Set(allReasoningShifts)];
  const uniquePivots = [...new Set(allPivotPoints)];

  let confidenceEvolution: AggregatedInsights['confidenceEvolution'];
  if (firstConfidence !== undefined && lastConfidence !== undefined) {
    confidenceEvolution = {
      initial: firstConfidence.initial,
      final: lastConfidence.final,
      trajectory:
        lastConfidence.final > firstConfidence.initial
          ? 'increased'
          : lastConfidence.final < firstConfidence.initial
            ? 'decreased'
            : 'stable',
    };
  }

  return {
    successPatterns: uniqueSuccess,
    failurePatterns: uniqueFailure,
    classifiedFailures,
    adjustments: allAdjustments,
    totalLessons: planHistory.filter((s) => s.lessons !== undefined).length,
    confidenceEvolution,
    reasoningShifts: uniqueShifts,
    pivotPoints: uniquePivots,
  };
}
