// src/reactor/__tests__/experience-logger.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  logExperienceSystemSummary,
  logPhase85LessonsIntegration,
  logPhase46ToolEffectiveness,
} from '../ExperienceLogger.js';

describe('ExperienceLogger (observability smoke)', () => {
  const spy = vi.spyOn(console, 'log').mockImplementation(() => {});

  afterEach(() => { spy.mockClear(); });

  it('logExperienceSystemSummary writes to console without throwing', () => {
    // SCENARIO: smoke - module loads, function runs end-to-end
    // INPUT
    logExperienceSystemSummary('scenario-001', 3, true, 'proceed', 2, true);
    // EXPECTED
    expect(spy).toHaveBeenCalled();
    const log = spy.mock.calls.map((c) => String(c[0])).join('\n');
    expect(log).toContain('EXPERIENCE SYSTEM SUMMARY');
    expect(log).toContain('scenario-001');
    expect(log).toContain('Decision: proceed');
  });

  it('logPhase85LessonsIntegration formats SUCCESS / FAILED correctly', () => {
    // SCENARIO: success path
    // INPUT
    logPhase85LessonsIntegration(5, 2, true, true, 'scenario-002');
    const successLog = spy.mock.calls.map((c) => String(c[0])).join('\n');
    spy.mockClear();
    // INPUT: failure path
    logPhase85LessonsIntegration(0, 0, false, false, 'scenario-003');
    const failureLog = spy.mock.calls.map((c) => String(c[0])).join('\n');
    // EXPECTED
    expect(successLog).toContain('Scenario success: SUCCESS');
    expect(failureLog).toContain('Scenario success: FAILED');
  });

  it('logPhase46ToolEffectiveness reports counts and prompt-injected flag', () => {
    // SCENARIO: typical stats
    // INPUT
    logPhase46ToolEffectiveness({
      total: 10, highValue: 3, stable: 4, degrading: 2, unreliable: 1, promptInjected: true,
    }, 'scenario-004');
    // EXPECTED
    const log = spy.mock.calls.map((c) => String(c[0])).join('\n');
    expect(log).toContain('Total tools: 10');
    expect(log).toContain('High-value: 3');
    expect(log).toContain('Prompt injected: Yes');
  });
});
