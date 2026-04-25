// src/types/idea-stats.ts
// Observability shapes used by ExperienceLogger, PredictionGenerator, and
// PlanGenerator. Mirrors the load-bearing surface of the source idea-stats.ts
// trimmed of PropTech-specific fields.

export interface PrecedentIntent {
  action: string;
  subject: string;
}

export interface PrecedentPlan {
  calls: string[];
  maturationStage?: 'freeform' | 'specified' | 'resolved';
  reasoning?: string;
}

export interface PrecedentInput {
  query: string;
}

export interface PrecedentContext {
  input: PrecedentInput;
  intent: PrecedentIntent;
}

export interface ProcessIdeaSummary {
  ref: string;
  context: PrecedentContext;
  plan: PrecedentPlan;
  success: boolean;
  iterations: number;
  duration: number;
  failureTrace?: FailureTrace;
}

export interface FailureTrace {
  errorPattern: string;
  failedTool?: string;
  iteration: number;
  details?: string;
}

export interface ToolSequence {
  calls: string[];
  successRate: number;
  totalRuns: number;
}

export interface FailurePattern {
  pattern: string;
  frequency: number;
  category?: string;
}

export interface HistoricalStatsBase {
  totalRuns: number;
  successRate: number;
  avgIterations: number;
  avgDuration: number;
}

export interface HistoricalRecommendations {
  tools: string[];
  avoidPatterns: string[];
  warnings?: string[];
}

export interface HistoricalContext {
  precedents: Array<{
    ref: string;
    intent: PrecedentIntent;
    plan: { calls: string[] };
    success: boolean;
    iterations: number;
    duration: number;
  }>;
  stats: HistoricalStatsBase;
  recommendations: HistoricalRecommendations;
}

export interface EnrichedStats extends HistoricalStatsBase {
  totalProcessIdeas: number;
  dominantActions: string[];
}

export interface EnrichedRecommendations {
  suggestedTools: string[];
  avoidPatterns: string[];
  warnings: string[];
}

export interface EnrichedContext {
  precedents: ProcessIdeaSummary[];
  patterns: {
    successfulSequences: ToolSequence[];
    failurePatterns: FailurePattern[];
    maturationStage: 'freeform' | 'specified' | 'resolved';
  };
  stats: EnrichedStats;
  recommendations: EnrichedRecommendations;
}
