// src/reactor/__tests__/insights-aggregator.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import { aggregateInsights } from '../InsightsAggregator.js';
import type { PlanSnapshot, ScenarioLessons, ClassifiedFailure } from '../../types/index.js';

const makeSnapshot = (lessons: ScenarioLessons | undefined, iteration: number): PlanSnapshot => ({
  iteration,
  calls: [],
  phase: 'initial',
  executedCount: 0,
  skippedCount: 0,
  timestamp: `2026-01-01T0${iteration}:00:00Z`,
  lessons,
});

describe('aggregateInsights', () => {
  it('returns empty aggregates for empty history', () => {
    // SCENARIO + INPUT
    const out = aggregateInsights([]);
    // EXPECTED
    expect(out.successPatterns).toEqual([]);
    expect(out.failurePatterns).toEqual([]);
    expect(out.classifiedFailures.size).toBe(0);
    expect(out.adjustments).toEqual([]);
    expect(out.totalLessons).toBe(0);
    expect(out.confidenceEvolution).toBeUndefined();
    expect(out.reasoningShifts).toEqual([]);
    expect(out.pivotPoints).toEqual([]);
  });

  it('deduplicates success and failure patterns across iterations', () => {
    // SCENARIO: same pattern repeats in 2 snapshots
    // INPUT
    const lessons: ScenarioLessons = {
      summary: '',
      successPatterns: ['fetch then parse'],
      failurePatterns: ['rate-limit'],
    };
    const out = aggregateInsights([makeSnapshot(lessons, 1), makeSnapshot(lessons, 2)]);
    // EXPECTED
    expect(out.successPatterns).toEqual(['fetch then parse']);
    expect(out.failurePatterns).toEqual(['rate-limit']);
    expect(out.totalLessons).toBe(2);
  });

  it('groups ClassifiedFailures by category and stringifies them', () => {
    // SCENARIO: two classified failures, one of each category
    // INPUT
    const cf1: ClassifiedFailure = { category: 'tool_error', pattern: 'fetch timed out' };
    const cf2: ClassifiedFailure = { category: 'tool_error', pattern: 'parse exploded' };
    const cf3: ClassifiedFailure = { category: 'sequence_error', pattern: 'out of order' };
    const lessons: ScenarioLessons = {
      summary: '',
      successPatterns: [],
      failurePatterns: [cf1, cf2, cf3],
    };
    const out = aggregateInsights([makeSnapshot(lessons, 1)]);
    // EXPECTED
    expect(out.classifiedFailures.get('tool_error')?.length).toBe(2);
    expect(out.classifiedFailures.get('sequence_error')?.length).toBe(1);
    expect(out.failurePatterns).toContain('[tool_error] fetch timed out');
    expect(out.failurePatterns).toContain('[sequence_error] out of order');
  });

  it('does not deduplicate parameterAdjustments (context-sensitive)', () => {
    // SCENARIO: same adjustment in 2 iterations
    // INPUT
    const adj = { tool: 'fetch', param: 'timeoutMs', before: 1000, after: 5000, reason: 'slow' };
    const lessons: ScenarioLessons = {
      summary: '',
      successPatterns: [],
      failurePatterns: [],
      parameterAdjustments: [adj],
    };
    const out = aggregateInsights([makeSnapshot(lessons, 1), makeSnapshot(lessons, 2)]);
    // EXPECTED
    expect(out.adjustments).toHaveLength(2);
  });

  it('computes confidence trajectory (increased / decreased / stable)', () => {
    // SCENARIO: 3 separate test cases via construction
    // INPUT + EXPECTED
    const make = (initial: number, final: number): PlanSnapshot[] => ([
      makeSnapshot({ summary: '', successPatterns: [], failurePatterns: [], confidenceEvolution: { initial, final: initial } }, 1),
      makeSnapshot({ summary: '', successPatterns: [], failurePatterns: [], confidenceEvolution: { initial: final, final } }, 2),
    ]);
    expect(aggregateInsights(make(0.3, 0.8)).confidenceEvolution?.trajectory).toBe('increased');
    expect(aggregateInsights(make(0.8, 0.3)).confidenceEvolution?.trajectory).toBe('decreased');
    expect(aggregateInsights(make(0.5, 0.5)).confidenceEvolution?.trajectory).toBe('stable');
  });

  it('skips snapshots without lessons', () => {
    // SCENARIO: 1 snapshot with lessons + 1 without
    // INPUT
    const lessons: ScenarioLessons = { summary: '', successPatterns: ['p1'], failurePatterns: [] };
    const out = aggregateInsights([makeSnapshot(lessons, 1), makeSnapshot(undefined, 2)]);
    // EXPECTED
    expect(out.successPatterns).toEqual(['p1']);
    expect(out.totalLessons).toBe(1);
  });

  it('aggregates reasoning shifts and pivot points across iterations', () => {
    // SCENARIO: reasoningEvolution in 2 snapshots
    // INPUT
    const a: ScenarioLessons = {
      summary: '', successPatterns: [], failurePatterns: [],
      reasoningEvolution: { shifts: ['shift-a'], pivotPoints: ['pivot-1'] },
    };
    const b: ScenarioLessons = {
      summary: '', successPatterns: [], failurePatterns: [],
      reasoningEvolution: { shifts: ['shift-b'] },
    };
    const out = aggregateInsights([makeSnapshot(a, 1), makeSnapshot(b, 2)]);
    // EXPECTED
    expect(out.reasoningShifts.sort()).toEqual(['shift-a', 'shift-b']);
    expect(out.pivotPoints).toEqual(['pivot-1']);
  });
});
