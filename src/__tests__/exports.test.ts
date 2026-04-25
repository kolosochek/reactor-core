// src/__tests__/exports.test.ts
// SCENARIO->INPUT->EXPECTED: package public surface

import { describe, expect, it } from 'vitest';
import * as pkg from '../index.js';

describe('package public exports', () => {
  it('exports Reactor + MissingDomainError + IdeaBuilder', () => {
    // SCENARIO: top-level Reactor API is reachable from the package barrel
    // EXPECTED
    expect(pkg.Reactor).toBeDefined();
    expect(pkg.MissingDomainError).toBeDefined();
    expect(pkg.IdeaBuilder).toBeDefined();
    expect(pkg.createMeta).toBeTypeOf('function');
  });

  it('exports Plan helpers', () => {
    // SCENARIO: adapter-side plan helpers are reachable
    // EXPECTED
    expect(pkg.PlanBuilder).toBeDefined();
    expect(pkg.getPlan).toBeTypeOf('function');
    expect(pkg.listPlans).toBeTypeOf('function');
  });

  it('exports message type guards (runtime)', () => {
    // SCENARIO: the type guards for messages travel through the barrel
    // EXPECTED
    expect(pkg.isInputMessage).toBeTypeOf('function');
    expect(pkg.isPlanMessage).toBeTypeOf('function');
    expect(pkg.isDataMessage).toBeTypeOf('function');
    expect(pkg.isMetaMessage).toBeTypeOf('function');
  });

  it('exports InMemoryRepositories and createOpenRouter', () => {
    // SCENARIO: ref implementations for storage and LLM
    // EXPECTED
    expect(pkg.InMemoryRepositories).toBeDefined();
    expect(pkg.createOpenRouter).toBeTypeOf('function');
  });
});
