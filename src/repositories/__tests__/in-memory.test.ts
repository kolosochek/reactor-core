// src/repositories/__tests__/in-memory.test.ts
// SCENARIO->INPUT->EXPECTED for each repo

import { describe, expect, it, beforeEach } from 'vitest';
import { InMemoryRepositories } from '../in-memory.js';
import type { Lesson, ExperienceRecord, Idea, Prediction } from '../../types/index.js';

describe('InMemoryRepositories', () => {
  let repos: InMemoryRepositories;
  beforeEach(() => { repos = new InMemoryRepositories(); });

  describe('lessons', () => {
    it('upserts and lists by topic', async () => {
      // INPUT: two lessons, different topics
      await repos.lessons.upsert({ id: 'l1', topic: 'rate-limit', description: 'wait 1s', createdAt: '2026-01-01' });
      await repos.lessons.upsert({ id: 'l2', topic: 'auth', description: 'use cookie', createdAt: '2026-01-02' });
      // EXPECTED: filter by topic returns the one match
      const out = await repos.lessons.list({ topic: 'rate-limit' });
      expect(out).toHaveLength(1);
      expect(out[0]?.id).toBe('l1');
    });

    it('upserts overwrites existing id', async () => {
      // INPUT: same id, two contents
      await repos.lessons.upsert({ id: 'l1', topic: 't', description: 'first', createdAt: '2026-01-01' });
      await repos.lessons.upsert({ id: 'l1', topic: 't', description: 'second', createdAt: '2026-01-02' });
      // EXPECTED: only the second remains
      const all = await repos.lessons.list({});
      expect(all).toHaveLength(1);
      expect(all[0]?.description).toBe('second');
    });

    it('removes by id', async () => {
      // INPUT
      await repos.lessons.upsert({ id: 'l1', topic: 't', description: 'c', createdAt: '2026-01-01' });
      // EXPECTED
      await repos.lessons.remove('l1');
      expect(await repos.lessons.list({})).toEqual([]);
    });

    it('respects limit', async () => {
      // INPUT: 5 lessons
      for (let i = 0; i < 5; i++) {
        await repos.lessons.upsert({ id: `l${i}`, topic: 't', description: 'c', createdAt: `2026-01-0${i + 1}` });
      }
      // EXPECTED: limit caps at 3
      expect(await repos.lessons.list({ limit: 3 })).toHaveLength(3);
    });
  });

  describe('experience', () => {
    it('appends and lists by toolName', async () => {
      // INPUT
      const r: ExperienceRecord = {
        id: 'e1',
        toolName: 'fetch',
        input: { url: 'x' },
        output: { ok: true },
        outcome: 'success',
        durationMs: 42,
        createdAt: '2026-01-01',
      };
      await repos.experience.append(r);
      // EXPECTED
      const out = await repos.experience.list({ toolName: 'fetch' });
      expect(out).toEqual([r]);
    });

    it('filters by outcome', async () => {
      // INPUT: one success, one failure
      await repos.experience.append({
        id: 'e1', toolName: 't', input: null, output: null,
        outcome: 'success', durationMs: 1, createdAt: '2026-01-01',
      });
      await repos.experience.append({
        id: 'e2', toolName: 't', input: null, output: null,
        outcome: 'failure', durationMs: 1, createdAt: '2026-01-02',
      });
      // EXPECTED
      const fails = await repos.experience.list({ outcome: 'failure' });
      expect(fails).toHaveLength(1);
      expect(fails[0]?.id).toBe('e2');
    });
  });

  describe('ideas', () => {
    it('saves and loads idea + solution', async () => {
      // INPUT
      const idea: Idea = {
        schema: { oneOf: [] },
        context: [{ type: 'meta', meta: { domain: 'd', path: '/p', version: '1' } } as never],
        solution: null,
      };
      // EXPECTED
      const id = await repos.ideas.save(idea, null);
      expect(typeof id).toBe('string');
      const loaded = await repos.ideas.load(id);
      expect(loaded?.idea).toEqual(idea);
      expect(loaded?.solution).toBeNull();
    });

    it('returns null when loading missing id', async () => {
      // INPUT: no save
      // EXPECTED
      expect(await repos.ideas.load('missing')).toBeNull();
    });

    it('list returns saved ideas with their meta', async () => {
      // INPUT: save 2 ideas with valid meta
      const ideaA: Idea = {
        schema: { oneOf: [] },
        context: [{
          type: 'meta',
          meta: {
            domain: 'reactor.test',
            path: '/a',
            version: '1.0.0',
            branches: ['main'],
            createdAt: '2026-01-01T00:00:00Z',
          },
        } as never],
        solution: null,
      };
      const ideaB: Idea = {
        schema: { oneOf: [] },
        context: [{
          type: 'meta',
          meta: {
            domain: 'reactor.other',
            path: '/b',
            version: '2.0.0',
            branches: ['main'],
            createdAt: '2026-01-02T00:00:00Z',
          },
        } as never],
        solution: null,
      };
      await repos.ideas.save(ideaA, null);
      await repos.ideas.save(ideaB, null);
      // EXPECTED
      const all = await repos.ideas.list({});
      expect(all).toHaveLength(2);
      expect(all.map((e) => e.meta.domain).sort()).toEqual(['reactor.other', 'reactor.test']);
    });

    it('list filters by domain', async () => {
      // INPUT
      const make = (domain: string, path: string): Idea => ({
        schema: { oneOf: [] },
        context: [{
          type: 'meta',
          meta: { domain, path, version: '1', branches: ['main'], createdAt: '2026-01-01T00:00:00Z' },
        } as never],
        solution: null,
      });
      await repos.ideas.save(make('reactor.alpha', '/1'), null);
      await repos.ideas.save(make('reactor.beta', '/2'), null);
      // EXPECTED
      const alpha = await repos.ideas.list({ domain: 'reactor.alpha' });
      expect(alpha).toHaveLength(1);
      expect(alpha[0]?.meta.domain).toBe('reactor.alpha');
    });

    it('list filters by hasSolution', async () => {
      // INPUT
      const idea: Idea = {
        schema: { oneOf: [] },
        context: [{
          type: 'meta',
          meta: { domain: 'd', path: '/p', version: '1', branches: ['main'], createdAt: '2026-01-01T00:00:00Z' },
        } as never],
        solution: null,
      };
      await repos.ideas.save(idea, null);
      await repos.ideas.save(idea, {
        meta: idea.context[0]?.type === 'meta' ? (idea.context[0] as { type: 'meta'; meta: never }).meta : ({} as never),
        calls: [],
        output: { ok: true },
      });
      // EXPECTED
      const withSolution = await repos.ideas.list({ hasSolution: true });
      expect(withSolution).toHaveLength(1);
      const withoutSolution = await repos.ideas.list({ hasSolution: false });
      expect(withoutSolution).toHaveLength(1);
    });

    it('list skips ideas whose context lacks a meta message', async () => {
      // INPUT: save 1 idea WITH meta and 1 WITHOUT
      const withMeta: Idea = {
        schema: { oneOf: [] },
        context: [{
          type: 'meta',
          meta: { domain: 'd', path: '/p', version: '1', branches: ['main'], createdAt: '2026-01-01T00:00:00Z' },
        } as never],
        solution: null,
      };
      const withoutMeta: Idea = {
        schema: { oneOf: [] },
        context: [{ type: 'input', input: 'x' } as never],
        solution: null,
      };
      await repos.ideas.save(withMeta, null);
      await repos.ideas.save(withoutMeta, null);
      // EXPECTED: list returns only the one with meta
      const all = await repos.ideas.list({});
      expect(all).toHaveLength(1);
      expect(all[0]?.meta.domain).toBe('d');
    });
  });

  describe('predictions', () => {
    it('saves and lists by toolName', async () => {
      // INPUT
      const p: Prediction = {
        id: 'p1', toolName: 'fetch',
        expectedOutcome: 'success', confidence: 0.8,
        rationale: 'historical', createdAt: '2026-01-01',
      };
      await repos.predictions.save(p);
      // EXPECTED
      expect(await repos.predictions.list({ toolName: 'fetch' })).toEqual([p]);
    });
  });
});
