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
