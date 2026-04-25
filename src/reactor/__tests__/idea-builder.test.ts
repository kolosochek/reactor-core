// src/reactor/__tests__/idea-builder.test.ts
// SCENARIO->INPUT->EXPECTED
// scenario: build a minimal Idea using IdeaBuilder
// input:    new IdeaBuilder().withMeta(createMeta(...)).withInput(...).withTools(stub).build()
// expected: Idea has meta message, input message; solution is null

import { describe, expect, it } from 'vitest';
import type { Schema } from '@augceo/schemistry';
import { IdeaBuilder, createMeta } from '../IdeaBuilder.js';

// Minimal stub Schema satisfying getToolName() — uses title fallback
const stubTool: Schema = {
  title: 'StubTool',
  description: 'Smoke test stub',
  parameters: {},
} as unknown as Schema;

describe('IdeaBuilder', () => {
  it('builds an Idea with meta and input', () => {
    // INPUT
    const idea = new IdeaBuilder()
      .withMeta(createMeta('test', '/test/1', { version: '1.0' }))
      .withInput('hello world', { type: 'string' })
      .withTools(stubTool)
      .build();

    // EXPECTED
    expect(idea.solution).toBeNull();
    expect(idea.context.find((m) => m.type === 'meta')).toBeDefined();
    expect(idea.context.find((m) => m.type === 'input')).toBeDefined();
  });
});
