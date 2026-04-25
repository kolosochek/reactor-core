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
      await repos.lessons.upsert({ id: 'l1', topic: 'rate-limit', content: 'wait 1s', createdAt: '2026-01-01' });
      await repos.lessons.upsert({ id: 'l2', topic: 'auth', content: 'use cookie', createdAt: '2026-01-02' });
      // EXPECTED: filter by topic returns the one match
      const out = await repos.lessons.list({ topic: 'rate-limit' });
      expect(out).toHaveLength(1);
      expect(out[0]?.id).toBe('l1');
    });

    it('upserts overwrites existing id', async () => {
      // INPUT: same id, two contents
      await repos.lessons.upsert({ id: 'l1', topic: 't', content: 'first', createdAt: '2026-01-01' });
      await repos.lessons.upsert({ id: 'l1', topic: 't', content: 'second', createdAt: '2026-01-02' });
      // EXPECTED: only the second remains
      const all = await repos.lessons.list({});
      expect(all).toHaveLength(1);
      expect(all[0]?.content).toBe('second');
    });

    it('removes by id', async () => {
      // INPUT
      await repos.lessons.upsert({ id: 'l1', topic: 't', content: 'c', createdAt: '2026-01-01' });
      // EXPECTED
      await repos.lessons.remove('l1');
      expect(await repos.lessons.list({})).toEqual([]);
    });

    it('respects limit', async () => {
      // INPUT: 5 lessons
      for (let i = 0; i < 5; i++) {
        await repos.lessons.upsert({ id: `l${i}`, topic: 't', content: 'c', createdAt: `2026-01-0${i + 1}` });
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
