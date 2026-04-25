// src/repositories/__tests__/in-memory-tools.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it, beforeEach } from 'vitest';
import { InMemoryRepositories } from '../in-memory.js';
import type { ToolMetrics } from '../../types/index.js';

describe('InMemoryToolsRepository', () => {
  let repos: InMemoryRepositories;
  beforeEach(() => { repos = new InMemoryRepositories(); });

  const make = (overrides: Partial<ToolMetrics> & Pick<ToolMetrics, 'toolRef'>): ToolMetrics => ({
    toolRef: overrides.toolRef,
    capabilityName: overrides.capabilityName ?? 'unnamed',
    classification: overrides.classification ?? 'stable',
    successRate: overrides.successRate ?? 0.5,
    totalExecutions: overrides.totalExecutions ?? 10,
    avgDuration: overrides.avgDuration ?? 100,
    crystallizationScore: overrides.crystallizationScore ?? 0.5,
    domain: overrides.domain,
    lastUpdatedAt: overrides.lastUpdatedAt,
  });

  it('upsert + get round-trip', async () => {
    // SCENARIO: write a metric, read it back by ref
    // INPUT
    const metric = make({ toolRef: 'hhru:fetch:v1', capabilityName: 'fetch' });
    await repos.tools.upsert(metric);
    // EXPECTED
    expect(await repos.tools.get('hhru:fetch:v1')).toEqual(metric);
  });

  it('get returns null on miss', async () => {
    // SCENARIO: empty repo
    // INPUT: lookup non-existent ref
    // EXPECTED
    expect(await repos.tools.get('missing:ref:v1')).toBeNull();
  });

  it('upsert overwrites by toolRef', async () => {
    // SCENARIO: same ref, two writes
    // INPUT
    await repos.tools.upsert(make({ toolRef: 't:a:1', successRate: 0.4 }));
    await repos.tools.upsert(make({ toolRef: 't:a:1', successRate: 0.9 }));
    // EXPECTED: only second remains
    const all = await repos.tools.list();
    expect(all).toHaveLength(1);
    expect(all[0]?.successRate).toBe(0.9);
  });

  it('list filters by classification + minSuccessRate', async () => {
    // SCENARIO: two tools, only one passes both filters
    // INPUT
    await repos.tools.upsert(make({
      toolRef: 't:fetch:1', capabilityName: 'fetch',
      classification: 'high_value', successRate: 0.95, totalExecutions: 100,
    }));
    await repos.tools.upsert(make({
      toolRef: 't:parse:1', capabilityName: 'parse',
      classification: 'unreliable', successRate: 0.4, totalExecutions: 20,
    }));
    // EXPECTED: only fetch matches
    const found = await repos.tools.list({ classification: 'high_value', minSuccessRate: 0.5 });
    expect(found).toHaveLength(1);
    expect(found[0]?.capabilityName).toBe('fetch');
  });

  it('list filters by domain and minTotalExecutions', async () => {
    // SCENARIO: two domains, two execution counts
    // INPUT
    await repos.tools.upsert(make({ toolRef: 'a:1:1', domain: 'hhru', totalExecutions: 5 }));
    await repos.tools.upsert(make({ toolRef: 'a:2:1', domain: 'hhru', totalExecutions: 50 }));
    await repos.tools.upsert(make({ toolRef: 'a:3:1', domain: 'other', totalExecutions: 99 }));
    // EXPECTED: only hhru with >=10 execs
    const found = await repos.tools.list({ domain: 'hhru', minTotalExecutions: 10 });
    expect(found).toHaveLength(1);
    expect(found[0]?.toolRef).toBe('a:2:1');
  });

  it('list with no query returns all', async () => {
    // SCENARIO: no filter
    // INPUT
    await repos.tools.upsert(make({ toolRef: 't:1' }));
    await repos.tools.upsert(make({ toolRef: 't:2' }));
    // EXPECTED
    expect(await repos.tools.list()).toHaveLength(2);
  });

  it('list respects limit', async () => {
    // SCENARIO: 4 tools, limit=2
    // INPUT
    for (let i = 1; i <= 4; i++) {
      await repos.tools.upsert(make({ toolRef: `t:${i}:1` }));
    }
    // EXPECTED
    expect(await repos.tools.list({ limit: 2 })).toHaveLength(2);
  });
});
