// src/reactor/LessonsIntegration.ts
// F1 factory + standalone pure helpers. Storage-bound methods close over
// LessonsRepository injected via createLessonsIntegration({ lessons }).
//
// Methods omitted from this port (require richer SPI than @dkolosovsky/reactor-core
// currently exposes - move to consumer adapter or a future SPI extension):
//   - recordLessonApplications  (needs LessonApplicationsRepository)
//   - evaluateLessonOutcomes    (needs LessonApplicationsRepository + LessonOutcomesRepository)

import { randomUUID } from 'node:crypto';
import type {
  Lesson,
  LessonsRepository,
  NewLesson,
  ScenarioLessons,
  LessonClassification,
} from '../types/index.js';
import {
  LessonsMerger,
  type RankedLesson,
  type WeightedLessonSource,
} from './LessonsMerger.js';

// ──────────────────────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────────────────────

export interface LessonsIntegrationDeps {
  lessons: LessonsRepository;
}

export interface AppliedLessonRecord {
  lessonRef: string;
  influenceType: string;
  influenceDescription: string;
  effectivenessAtApplication: number;
}

interface ConstraintLessonEvidence {
  type: 'constraint_feasibility';
  constraint: string;
  mappingType: 'derivable' | 'approximable' | 'unsupported';
  outcome: 'success' | 'failure';
  alternative: string | undefined;
}

// ──────────────────────────────────────────────────────────────────────────
// Pure helpers (no storage)
// ──────────────────────────────────────────────────────────────────────────

export function formatLessonsForPrompt(rankedLessons: RankedLesson[]): string {
  return LessonsMerger.format(rankedLessons);
}

export function extractPathCorrectionLesson(
  domain: string,
  toolName: string,
  incorrectPath: string,
  correctPath: string,
  scenarioRef: string,
): NewLesson {
  return {
    domain,
    type: 'anti_pattern',
    description: `Path "${incorrectPath}" should be "${correctPath}" (tool: ${toolName})`,
    evidence: {
      failureContext: JSON.stringify({
        type: 'path_correction',
        tool: toolName,
        incorrectPath,
        correctPath,
      }),
    },
    sourceScenarioRef: scenarioRef,
    classification: 'avoid',
    effectivenessScore: 0.0,
    applicationCount: 0,
    outcomes: { helpful: 0, neutral: 0, harmful: 1, inconclusive: 0 },
    recommendedAction: 'suggest',
  };
}

export function extractConstraintLesson(
  domain: string,
  constraintName: string,
  mappingType: 'derivable' | 'approximable' | 'unsupported',
  outcome: 'success' | 'failure',
  alternative: string | undefined,
  scenarioRef: string,
): NewLesson {
  const evidence: ConstraintLessonEvidence = {
    type: 'constraint_feasibility',
    constraint: constraintName,
    mappingType,
    outcome,
    alternative,
  };

  let classification: LessonClassification;
  let effectivenessScore: number;

  if (mappingType === 'unsupported') {
    classification = 'avoid';
    effectivenessScore = 0.0;
  } else if (outcome === 'success') {
    classification = 'context_dependent';
    effectivenessScore = 0.6;
  } else {
    classification = 'insufficient_data';
    effectivenessScore = 0.3;
  }

  return {
    domain,
    type: 'constraint',
    description: `Constraint "${constraintName}" (${mappingType}): ${outcome}${alternative !== undefined ? ` - ${alternative}` : ''}`,
    evidence: {
      failureContext: JSON.stringify(evidence),
    },
    sourceScenarioRef: scenarioRef,
    classification,
    effectivenessScore,
    applicationCount: 0,
    outcomes: {
      helpful: outcome === 'success' ? 1 : 0,
      neutral: 0,
      harmful: outcome === 'failure' ? 1 : 0,
      inconclusive: 0,
    },
    recommendedAction: 'suggest',
  };
}

export function convertScenarioLessonsToRecords(
  scenarioLessons: ScenarioLessons,
  domain: string,
  scenarioRef: string,
): NewLesson[] {
  const records: NewLesson[] = [];

  for (const pattern of scenarioLessons.successPatterns ?? []) {
    records.push({
      domain,
      type: 'sequence',
      description: pattern,
      evidence: { toolSequence: [pattern] },
      sourceScenarioRef: scenarioRef,
      classification: 'replicate',
      effectivenessScore: 0.6,
      applicationCount: 0,
      outcomes: { helpful: 1, neutral: 0, harmful: 0, inconclusive: 0 },
      recommendedAction: 'suggest',
    });
  }

  for (const pattern of scenarioLessons.failurePatterns ?? []) {
    const description = typeof pattern === 'string' ? pattern : pattern.pattern;
    const failureContext = typeof pattern === 'string' ? undefined : pattern.context ?? pattern.toolRef;

    records.push({
      domain,
      type: 'anti_pattern',
      description,
      evidence: failureContext !== undefined ? { failureContext } : undefined,
      sourceScenarioRef: scenarioRef,
      classification: 'avoid',
      effectivenessScore: 0.3,
      applicationCount: 0,
      outcomes: { helpful: 0, neutral: 0, harmful: 1, inconclusive: 0 },
      recommendedAction: 'suggest',
    });
  }

  for (const adj of scenarioLessons.parameterAdjustments ?? []) {
    records.push({
      domain,
      type: 'parameter',
      description: `${adj.tool}.${adj.param}: ${JSON.stringify(adj.before)} -> ${JSON.stringify(adj.after)} (${adj.reason})`,
      evidence: {
        parameterValue: { tool: adj.tool, param: adj.param, value: adj.after },
      },
      sourceScenarioRef: scenarioRef,
      classification: 'insufficient_data',
      effectivenessScore: 0.5,
      applicationCount: 0,
      outcomes: { helpful: 0, neutral: 1, harmful: 0, inconclusive: 0 },
      recommendedAction: 'suggest',
    });
  }

  return records;
}

// ──────────────────────────────────────────────────────────────────────────
// Factory: storage-bound methods close over LessonsRepository
// ──────────────────────────────────────────────────────────────────────────

function newLessonToLesson(record: NewLesson): Lesson {
  return {
    id: randomUUID(),
    topic: record.topic ?? record.type ?? 'general',
    description: record.description,
    source: record.source,
    createdAt: new Date().toISOString(),
    metadata: record.metadata,
    domain: record.domain,
    type: record.type,
    classification: record.classification,
    effectivenessScore: record.effectivenessScore,
    applicationCount: record.applicationCount,
    evidence: record.evidence,
    outcomes: record.outcomes,
    sourceScenarioRef: record.sourceScenarioRef,
    recommendedAction: record.recommendedAction,
  };
}

export function createLessonsIntegration(deps: LessonsIntegrationDeps) {
  const { lessons } = deps;

  return {
    /**
     * Phase 0: Load and merge lessons from all sources for a domain.
     */
    async loadLessonsForPlanning(domain: string): Promise<RankedLesson[]> {
      try {
        const crossScenarioLessons = await lessons.list({
          domain,
          minEffectiveness: 0.3,
          minApplications: 0,
          classification: ['replicate', 'avoid'],
        });

        const sources: WeightedLessonSource[] = [
          { source: 'cross_scenario', lessons: crossScenarioLessons },
        ];

        const ranked = LessonsMerger.merge(sources);
        const filtered = LessonsMerger.filter(ranked, {
          minWeightedScore: 0.2,
          maxLessons: 15,
        });
        return filtered;
      } catch (error) {
        console.error('[LessonsIntegration] FAILED to load lessons:', error);
        return [];
      }
    },

    /**
     * Phase 6 (Path Corrections): Store extracted path correction lessons.
     */
    async storePathCorrectionLessons(
      corrections: Array<{ toolName: string; originalPath: string; correctedPath: string }>,
      domain: string,
      scenarioRef: string,
    ): Promise<number> {
      if (corrections.length === 0) return 0;
      let stored = 0;
      for (const c of corrections) {
        try {
          const record = extractPathCorrectionLesson(domain, c.toolName, c.originalPath, c.correctedPath, scenarioRef);
          await lessons.upsert(newLessonToLesson(record));
          stored++;
        } catch (error) {
          console.error('[LessonsIntegration] Failed to store path correction:', error);
        }
      }
      return stored;
    },

    /**
     * Phase 6 (Constraint Feasibility): Store constraint lessons after a scenario.
     */
    async storeConstraintLessons(
      unsupportedConstraints: Array<{ name: string; alternative: string }>,
      domain: string,
      scenarioSuccess: boolean,
      scenarioRef: string,
    ): Promise<number> {
      if (unsupportedConstraints.length === 0) return 0;
      let stored = 0;
      for (const c of unsupportedConstraints) {
        try {
          const record = extractConstraintLesson(
            domain,
            c.name,
            'unsupported',
            scenarioSuccess ? 'success' : 'failure',
            c.alternative,
            scenarioRef,
          );
          await lessons.upsert(newLessonToLesson(record));
          stored++;
        } catch (error) {
          console.error('[LessonsIntegration] Failed to store constraint lesson:', error);
        }
      }
      return stored;
    },

    /**
     * Phase 8: Convert ScenarioLessons into Lesson records and persist them.
     */
    async storeLessons(
      scenarioLessons: ScenarioLessons,
      domain: string,
      scenarioRef: string,
    ): Promise<number> {
      const records = convertScenarioLessonsToRecords(scenarioLessons, domain, scenarioRef);
      let stored = 0;
      for (const record of records) {
        try {
          await lessons.upsert(newLessonToLesson(record));
          stored++;
        } catch (error) {
          console.error('[LessonsIntegration] FAILED to store lesson:', error);
        }
      }
      return stored;
    },
  };
}

export type LessonsIntegration = ReturnType<typeof createLessonsIntegration>;
