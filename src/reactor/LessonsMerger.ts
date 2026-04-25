// src/reactor/LessonsMerger.ts
// Source: ereal/reactor/src/reactor/LessonsMerger.ts
// Adjustments from verbatim:
//   - import Lesson from '../types/index.js' (was: '../../../src/db/lessons.schema.js')
//   - dedup by lesson.id (source used lesson.ref - core SPI has no 'ref' field)
//   - lesson.effectivenessScore / applicationCount are optional in core SPI;
//     fall back to 0 where source treated them as required.

import type { Lesson } from '../types/index.js';

// ──────────────────────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────────────────────

export type LessonSource =
  | 'cross_scenario'
  | 'historical'
  | 'in_scenario'
  | 'running';

export const LESSON_WEIGHTS: Record<LessonSource, number> = {
  cross_scenario: 0.7,
  historical: 0.5,
  in_scenario: 0.3,
  running: 0.2,
};

export interface WeightedLessonSource {
  source: LessonSource;
  lessons: Lesson[];
}

export interface RankedLesson {
  lesson: Lesson;
  effectivenessScore: number;
  weightedScore: number;
  source: LessonSource;
  sourceWeight: number;
  sources?: LessonSource[];
}

// ──────────────────────────────────────────────────────────────────────────
// Merger Functions
// ──────────────────────────────────────────────────────────────────────────

export function mergeLessonsWithPriority(
  sources: WeightedLessonSource[],
): RankedLesson[] {
  const lessonMap = new Map<string, RankedLesson>();

  for (const { source, lessons } of sources) {
    const weight = LESSON_WEIGHTS[source];

    for (const lesson of lessons) {
      const effectiveness = lesson.effectivenessScore ?? 0;
      const weightedScore = effectiveness * weight;
      const existing = lessonMap.get(lesson.id);

      if (existing) {
        if (weightedScore > existing.weightedScore) {
          existing.weightedScore = weightedScore;
          existing.source = source;
          existing.sourceWeight = weight;
        }
        existing.sources = existing.sources ?? [existing.source];
        if (!existing.sources.includes(source)) {
          existing.sources.push(source);
        }
      } else {
        lessonMap.set(lesson.id, {
          lesson,
          effectivenessScore: effectiveness,
          weightedScore,
          source,
          sourceWeight: weight,
        });
      }
    }
  }

  return Array.from(lessonMap.values()).sort(
    (a, b) => b.weightedScore - a.weightedScore,
  );
}

export function filterLessonsForPlan(
  rankedLessons: RankedLesson[],
  options: {
    minWeightedScore?: number;
    maxLessons?: number;
    includeContextDependent?: boolean;
  } = {},
): RankedLesson[] {
  const {
    minWeightedScore = 0.3,
    maxLessons = 10,
    includeContextDependent = false,
  } = options;

  return rankedLessons
    .filter((ranked) => {
      if (
        ranked.lesson.classification === 'replicate' ||
        ranked.lesson.classification === 'avoid'
      ) {
        return ranked.weightedScore >= minWeightedScore;
      }

      if (includeContextDependent && ranked.lesson.classification === 'context_dependent') {
        return ranked.weightedScore >= minWeightedScore * 1.5;
      }

      return false;
    })
    .slice(0, maxLessons);
}

export function formatLessonsForPrompt(rankedLessons: RankedLesson[]): string {
  if (rankedLessons.length === 0) {
    return '';
  }

  const replicateLessons = rankedLessons.filter(
    (r) => r.lesson.classification === 'replicate',
  );
  const avoidLessons = rankedLessons.filter(
    (r) => r.lesson.classification === 'avoid',
  );

  const lines: string[] = ['## Historical Patterns from Similar Scenarios'];

  if (replicateLessons.length > 0) {
    lines.push('');
    lines.push('### Patterns to REPLICATE (proven effective):');
    for (const ranked of replicateLessons) {
      const confidence = Math.round(ranked.weightedScore * 100);
      const apps = ranked.lesson.applicationCount ?? 0;
      lines.push(
        `- ${ranked.lesson.description} (${confidence}% confidence, ${apps} applications)`,
      );
    }
  }

  if (avoidLessons.length > 0) {
    lines.push('');
    lines.push('### Patterns to AVOID (proven ineffective):');
    for (const ranked of avoidLessons) {
      const confidence = Math.round((1 - ranked.weightedScore) * 100);
      const apps = ranked.lesson.applicationCount ?? 0;
      lines.push(
        `- ${ranked.lesson.description} (${confidence}% failure rate, ${apps} applications)`,
      );
    }
  }

  return lines.join('\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Exports
// ──────────────────────────────────────────────────────────────────────────

export const LessonsMerger = {
  merge: mergeLessonsWithPriority,
  filter: filterLessonsForPlan,
  format: formatLessonsForPrompt,
  WEIGHTS: LESSON_WEIGHTS,
};
