// src/types/lessons.ts
// Lesson types for Reactor's Lessons SPI. Mirrors the load-bearing surface of
// the source lessons.schema.ts but trimmed to what the core actually reads.

export type LessonType = 'sequence' | 'parameter' | 'constraint' | 'recovery' | 'anti_pattern';

export type LessonClassification =
  | 'replicate'
  | 'avoid'
  | 'context_dependent'
  | 'insufficient_data';

export type LessonAction = 'auto_apply' | 'suggest' | 'deprecate' | 'observe';

export type LessonAssessment = 'pending' | 'validated' | 'invalidated';

export interface LessonEvidence {
  toolSequence?: string[];
  parameterValue?: { tool: string; param: string; value: unknown };
  constraintMapping?: { userConstraint: string; queryCondition: string };
  recoveryStrategy?: { errorPattern: string; resolution: string };
  failureSignature?: { tool: string; cause: string };
  failureContext?: string;              // free-form JSON or text payload (matches source)
  notes?: string;
}

export interface LessonOutcomes {
  helpful: number;
  neutral: number;
  harmful: number;
  inconclusive: number;
  lastObservedAt?: string;
}

export interface Lesson {
  id: string;
  topic: string;
  description: string;                  // human-readable summary
  source?: string;
  createdAt: string;                    // ISO timestamp
  metadata?: Record<string, unknown>;
  // Rich (optional) fields harvested from the source schema
  domain?: string;
  type?: LessonType;
  classification?: LessonClassification;
  effectivenessScore?: number;
  applicationCount?: number;
  evidence?: LessonEvidence;
  outcomes?: LessonOutcomes;
  sourceScenarioRef?: string;
  recommendedAction?: LessonAction;
}

export interface NewLesson {
  topic?: string;                       // optional - source records often omit
  description: string;
  source?: string;
  domain?: string;
  type?: LessonType;
  classification?: LessonClassification;
  effectivenessScore?: number;
  applicationCount?: number;
  evidence?: LessonEvidence;
  outcomes?: LessonOutcomes;
  sourceScenarioRef?: string;
  recommendedAction?: LessonAction;
  metadata?: Record<string, unknown>;
}

export interface LessonsQuery {
  topic?: string;
  source?: string;
  since?: string;
  limit?: number;
  // Rich filters used by reactor-core LessonsIntegration
  domain?: string;
  minEffectiveness?: number;
  minApplications?: number;
  classification?: LessonClassification[];
}

// ──────────────────────────────────────────────────────────────────────────
// Scenario-level lesson aggregates (used by LessonsIntegration, InsightsAggregator)
// ──────────────────────────────────────────────────────────────────────────

export type FailureCategory =
  | 'tool_error'
  | 'sequence_error'
  | 'capability_gap'
  | 'constraint_violation'
  | 'timeout'
  | 'unknown';

export interface ClassifiedFailure {
  category: FailureCategory;
  pattern: string;                      // human-readable failure pattern (matches source)
  context?: string;
  toolRef?: string;
}

export interface ScenarioLessons {
  summary: string;
  successPatterns: string[];
  failurePatterns: string[] | ClassifiedFailure[];
  parameterAdjustments?: Array<{
    tool: string;
    param: string;
    before: unknown;
    after: unknown;
    reason: string;
  }>;
  confidenceEvolution?: {
    initial: number;
    final: number;
  };
  reasoningEvolution?: {
    shifts: string[];
    pivotPoints?: string[];
  };
}

export interface AppliedPattern {
  patternRef: string;
  classification: 'replicate' | 'avoid';
  influence: string;
  effectivenessScore: number;
}

export interface PlanSnapshot {
  iteration: number;
  calls: Array<{
    call: { _tool: string; [key: string]: unknown };
    status: 'pending' | 'executed' | 'skipped';
  }>;
  reasoning?: string;
  phase: 'initial' | 're-evaluation' | 'adjustment';
  executedCount: number;
  skippedCount: number;
  timestamp: string;
  lessons?: ScenarioLessons;
  appliedPatterns?: AppliedPattern[];
}
