// src/reactor/__tests__/plan.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it } from 'vitest';
import { PlanBuilder, getPlan, listPlans, sortSteps, getParallelSteps } from '../Plan.js';

describe('Plan (sanitized)', () => {
  it('does not register city-specific plans by default', () => {
    // SCENARIO: Plans registry is empty out of the box
    // INPUT: listPlans() on a fresh import
    // EXPECTED: no plan name contains 'batdongsan', 'nhatot', 'danang', 'nhatrang'
    const all = listPlans();
    for (const p of all) {
      expect(p.name.toLowerCase()).not.toMatch(/batdongsan|nhatot|danang|nhatrang/);
    }
  });

  it('PlanBuilder can construct a custom plan', () => {
    // SCENARIO: building a two-step plan with a dependency
    // INPUT: PlanBuilder('test.plan').step(...).step(...).build()
    // EXPECTED: correct name and step count
    const plan = new PlanBuilder('test.plan')
      .step('one', 'tool-a', { params: { foo: 'bar' } })
      .step('two', 'tool-b', { params: { baz: 'qux' }, dependsOn: ['one'] })
      .build();

    expect(plan.name).toBe('test.plan');
    expect(plan.steps).toHaveLength(2);
  });

  it('sortSteps respects dependsOn ordering', () => {
    // SCENARIO: steps with dependencies are topologically sorted
    // INPUT: steps where 'two' depends on 'one'
    // EXPECTED: 'one' comes before 'two' in output
    const plan = new PlanBuilder('sort-test')
      .step('two', 'tool-b', { dependsOn: ['one'] })
      .step('one', 'tool-a')
      .build();

    const sorted = sortSteps(plan.steps);
    const ids = sorted.map(s => s.id);

    expect(ids.indexOf('one')).toBeLessThan(ids.indexOf('two'));
  });

  it('getParallelSteps returns only steps with all deps completed', () => {
    // SCENARIO: two steps, one has an unmet dependency
    // INPUT: completed = {} (empty), steps = [one, two(depends on one)]
    // EXPECTED: only 'one' is returned
    const plan = new PlanBuilder('parallel-test')
      .step('one', 'tool-a')
      .step('two', 'tool-b', { dependsOn: ['one'] })
      .build();

    const ready = getParallelSteps(plan.steps, new Set());
    expect(ready).toHaveLength(1);
    expect(ready[0]?.id).toBe('one');
  });

  it('getPlan returns undefined for unknown name', () => {
    // SCENARIO: querying a name not registered in Plans
    // INPUT: getPlan('no-such-plan')
    // EXPECTED: undefined
    expect(getPlan('no-such-plan')).toBeUndefined();
  });
});
