// src/reactor/__tests__/lessons-integration.test.ts
// SCENARIO->INPUT->EXPECTED

import { describe, expect, it, beforeEach } from 'vitest';
import {
  createLessonsIntegration,
  extractPathCorrectionLesson,
  extractConstraintLesson,
  convertScenarioLessonsToRecords,
} from '../LessonsIntegration.js';
import { InMemoryRepositories } from '../../repositories/in-memory.js';
import type { Lesson, ScenarioLessons } from '../../types/index.js';

describe('LessonsIntegration (factory)', () => {
  let repos: InMemoryRepositories;
  let integration: ReturnType<typeof createLessonsIntegration>;

  beforeEach(() => {
    repos = new InMemoryRepositories();
    integration = createLessonsIntegration({ lessons: repos.lessons });
  });

  describe('loadLessonsForPlanning', () => {
    it('queries repository by domain and merge-filters into RankedLessons', async () => {
      // SCENARIO: 2 replicate-ready lessons in domain 'hhru', 1 in 'other'
      // INPUT
      const make = (id: string, domain: string, eff: number): Lesson => ({
        id,
        topic: 'planning',
        description: `lesson ${id}`,
        createdAt: '2026-01-01',
        domain,
        type: 'sequence',
        classification: 'replicate',
        effectivenessScore: eff,
        applicationCount: 5,
      });
      await repos.lessons.upsert(make('l1', 'hhru', 0.8));
      await repos.lessons.upsert(make('l2', 'hhru', 0.5));
      await repos.lessons.upsert(make('l3', 'other', 0.9));

      // EXPECTED: only hhru lessons appear, sorted by weighted score
      const ranked = await integration.loadLessonsForPlanning('hhru');
      expect(ranked).toHaveLength(2);
      expect(ranked.map((r) => r.lesson.id)).toEqual(['l1', 'l2']);
      expect(ranked[0]?.weightedScore).toBeGreaterThan(ranked[1]?.weightedScore ?? 0);
    });

    it('returns empty array when repository throws', async () => {
      // SCENARIO: repo.list throws - integration must not propagate
      // INPUT
      const broken = createLessonsIntegration({
        lessons: {
          list: async () => { throw new Error('boom'); },
          upsert: async () => {},
          remove: async () => {},
        },
      });
      // EXPECTED
      const ranked = await broken.loadLessonsForPlanning('hhru');
      expect(ranked).toEqual([]);
    });

    it('filters out non-replicate/avoid classifications', async () => {
      // SCENARIO: only insufficient_data lesson in repo
      // INPUT
      await repos.lessons.upsert({
        id: 'x', topic: 't', description: 'd', createdAt: '2026-01-01',
        domain: 'hhru', type: 'parameter', classification: 'insufficient_data',
        effectivenessScore: 0.9, applicationCount: 0,
      });
      // EXPECTED
      const ranked = await integration.loadLessonsForPlanning('hhru');
      expect(ranked).toEqual([]);
    });
  });

  describe('storeLessons', () => {
    it('persists scenario lessons via LessonsRepository', async () => {
      // SCENARIO: 1 success pattern + 1 failure pattern + 1 param adjust
      // INPUT
      const scenarioLessons: ScenarioLessons = {
        summary: 'mixed run',
        successPatterns: ['fetch then parse'],
        failurePatterns: ['hammered rate-limit'],
        parameterAdjustments: [
          { tool: 'fetch', param: 'timeoutMs', before: 1000, after: 5000, reason: 'slow upstream' },
        ],
      };
      // EXPECTED
      const stored = await integration.storeLessons(scenarioLessons, 'hhru', 'scenario-001');
      expect(stored).toBe(3);

      const all = await repos.lessons.list({ domain: 'hhru' });
      expect(all).toHaveLength(3);

      const types = all.map((l) => l.type).sort();
      expect(types).toEqual(['anti_pattern', 'parameter', 'sequence']);

      const success = all.find((l) => l.type === 'sequence');
      expect(success?.classification).toBe('replicate');
      expect(success?.outcomes?.helpful).toBe(1);
    });

    it('returns 0 when scenarioLessons has no patterns', async () => {
      // SCENARIO: empty arrays
      // INPUT
      const empty: ScenarioLessons = {
        summary: 'nothing',
        successPatterns: [],
        failurePatterns: [],
      };
      // EXPECTED
      expect(await integration.storeLessons(empty, 'hhru', 'scenario-002')).toBe(0);
      expect(await repos.lessons.list({})).toHaveLength(0);
    });
  });

  describe('storePathCorrectionLessons', () => {
    it('upserts one lesson per correction', async () => {
      // SCENARIO: 2 path corrections
      // INPUT
      const stored = await integration.storePathCorrectionLessons(
        [
          { toolName: 'fetch', originalPath: '/old', correctedPath: '/new' },
          { toolName: 'parse', originalPath: 'a.b', correctedPath: 'a.c' },
        ],
        'hhru',
        'scenario-003',
      );
      // EXPECTED
      expect(stored).toBe(2);
      const all = await repos.lessons.list({ domain: 'hhru' });
      expect(all).toHaveLength(2);
      expect(all.every((l) => l.type === 'anti_pattern')).toBe(true);
      expect(all.every((l) => l.classification === 'avoid')).toBe(true);
    });

    it('returns 0 on empty input without touching repo', async () => {
      // SCENARIO: empty array
      // INPUT
      const stored = await integration.storePathCorrectionLessons([], 'hhru', 'scenario-004');
      // EXPECTED
      expect(stored).toBe(0);
      expect(await repos.lessons.list({})).toHaveLength(0);
    });
  });

  describe('storeConstraintLessons', () => {
    it('records unsupported constraints with avoid classification', async () => {
      // SCENARIO: 1 unsupported constraint, scenario succeeded with workaround
      // INPUT
      const stored = await integration.storeConstraintLessons(
        [{ name: 'maxAge', alternative: 'use date filter' }],
        'hhru',
        true,
        'scenario-005',
      );
      // EXPECTED
      expect(stored).toBe(1);
      const all = await repos.lessons.list({ domain: 'hhru' });
      expect(all).toHaveLength(1);
      expect(all[0]?.type).toBe('constraint');
      expect(all[0]?.classification).toBe('avoid');
      expect(all[0]?.outcomes?.helpful).toBe(1);
    });
  });

  describe('pure helpers', () => {
    it('extractPathCorrectionLesson returns a NewLesson with anti_pattern type', () => {
      // SCENARIO: pure transformation
      // INPUT
      const rec = extractPathCorrectionLesson('hhru', 'fetch', '/old', '/new', 's-1');
      // EXPECTED
      expect(rec.type).toBe('anti_pattern');
      expect(rec.classification).toBe('avoid');
      expect(rec.description).toContain('/old');
      expect(rec.description).toContain('/new');
    });

    it('extractConstraintLesson chooses classification based on mappingType + outcome', () => {
      // SCENARIO: unsupported -> avoid; derivable+success -> context_dependent;
      //           approximable+failure -> insufficient_data
      // INPUT + EXPECTED
      expect(extractConstraintLesson('d', 'c', 'unsupported', 'failure', undefined, 's').classification).toBe('avoid');
      expect(extractConstraintLesson('d', 'c', 'derivable', 'success', undefined, 's').classification).toBe('context_dependent');
      expect(extractConstraintLesson('d', 'c', 'approximable', 'failure', undefined, 's').classification).toBe('insufficient_data');
    });

    it('convertScenarioLessonsToRecords handles all three pattern arrays', () => {
      // SCENARIO: 1 of each
      // INPUT
      const records = convertScenarioLessonsToRecords(
        {
          summary: '',
          successPatterns: ['s'],
          failurePatterns: ['f'],
          parameterAdjustments: [{ tool: 't', param: 'p', before: 0, after: 1, reason: 'r' }],
        },
        'd',
        'scenario',
      );
      // EXPECTED
      expect(records).toHaveLength(3);
      expect(records.map((r) => r.type).sort()).toEqual(['anti_pattern', 'parameter', 'sequence']);
    });
  });
});
