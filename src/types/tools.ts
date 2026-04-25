// src/types/tools.ts
// Tool effectiveness shapes used by ToolEffectivenessContext and CrystallizationEngine.

export type ToolClassification = 'high_value' | 'stable' | 'degrading' | 'unreliable';

export interface ToolMetrics {
  toolRef: string;                       // domain:capability:version
  capabilityName: string;
  classification: ToolClassification;
  successRate: number;                   // 0..1
  totalExecutions: number;
  avgDuration: number;                   // ms
  crystallizationScore: number;          // 0..1
  consistencyScore?: number;             // 0..1 - used by CrystallizationEngine
  recencyWeight?: number;                // 0..1 - used by CrystallizationEngine
  domain?: string;
  lastUpdatedAt?: string;
}

export interface RankedTool {
  ref: string;
  capabilityName: string;
  classification: ToolClassification;
  successRate: number;
  totalExecutions: number;
  avgDuration: number;
  crystallizationScore: number;
}

// ──────────────────────────────────────────────────────────────────────────
// Crystallization (used by CrystallizationEngine)
// ──────────────────────────────────────────────────────────────────────────

export type CrystallizationLevel = 'L3_latent' | 'L2_learned' | 'L1_explicit';

export interface ToolEffectiveness {
  toolRef: string;
  domain: string;
  capabilityName: string;
  successRate: number;
  consistencyScore: number;
  avgDuration: number;
  totalExecutions: number;
  classification: ToolClassification;
  crystallizationScore: number;
  recommendedLevel: CrystallizationLevel;
}

export interface CrystallizationThresholds {
  minSuccessRate: number;
  minExecutions: number;
  maxAvgLatency: number;
  l1SuccessRate: number;
  l1MinExecutions: number;
}

export const DEFAULT_CRYSTALLIZATION_THRESHOLDS: CrystallizationThresholds = {
  minSuccessRate: 0.7,
  minExecutions: 5,
  maxAvgLatency: 5000,
  l1SuccessRate: 0.9,
  l1MinExecutions: 20,
};

export interface CrystallizationRecommendation {
  toolRef: string;
  currentLevel: CrystallizationLevel;
  recommendedLevel: CrystallizationLevel;
  confidence: number;
  reasoning: string;
  activityTemplate?: string;
}
