// src/types/predictions.ts
import type { ExperienceOutcome } from './experience.js';

export interface Prediction {
  id: string;
  ideaId?: string;
  toolName: string;
  expectedOutcome: ExperienceOutcome;
  confidence: number;                   // 0..1
  rationale: string;
  createdAt: string;
}

export interface PredictionsQuery {
  toolName?: string;
  ideaId?: string;
  since?: string;
  limit?: number;
}

// ──────────────────────────────────────────────────────────────────────────
// Rich types used by PredictionGenerator (LLM-derived). Mirror the source
// predictions.schema.ts surface trimmed to what core actually consumes.
// ──────────────────────────────────────────────────────────────────────────

export interface ExpectedIterations {
  minimum: number;
  expected: number;
  maximum: number;
  confidence: number;                   // 0..1
}

export interface PredictedEffect {
  description: string;
  type?: string;
  target?: string;
  likelihood: number;
  confidence: number;
}

export type RiskType =
  | 'tool_failure'
  | 'sequence_error'
  | 'timeout'
  | 'constraint_violation'
  | 'data_unavailable'
  | 'capability_gap'
  | 'anti_pattern_match';

export type RiskSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface PredictedRisk {
  type: RiskType;
  description: string;
  probability: number;
  severity: RiskSeverity;
  affectedCalls: number[];
  mitigation?: { action: string; description: string };
  sourcePattern?: string;
}

export interface PredictionFactor {
  name: string;
  influence: 'positive' | 'negative' | 'neutral';
  weight: number;                       // 0..1
  explanation: string;
}

export interface HistoricalAnalogy {
  caseRef: string;
  similarity: number;
  outcome: 'success' | 'failure' | 'partial';
  relevantAspects: string[];
}

export interface PredictionReasoning {
  summary: string;
  factors: PredictionFactor[];
  analogies?: HistoricalAnalogy[];
  assumptions: string[];
}

export interface PlanModification {
  type: string;
  targetIndex: number | undefined;
  description: string;
  expectedImprovement: number;
}

export interface PlanAlternative {
  description: string;
  estimatedSuccessProbability: number;
}

export interface DecisionSupport {
  recommendation: 'proceed' | 'caution' | 'modify' | 'abort';
  confidence: number;
  rationale: string;
  modifications?: PlanModification[];
  alternatives?: PlanAlternative[];
}

export interface OutcomePrediction {
  predictionId: string;
  scenarioRef: string;
  planRef: string;
  successProbability: number;
  expectedIterations: ExpectedIterations;
  predictedEffects: PredictedEffect[];
  risks: PredictedRisk[];
  decision: DecisionSupport;
  reasoning: PredictionReasoning;
  predictedAt: string;
}
