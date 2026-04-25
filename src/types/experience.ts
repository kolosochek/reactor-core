// src/types/experience.ts
export type ExperienceOutcome = 'success' | 'failure' | 'partial';

export interface ExperienceRecord {
  id: string;
  toolName: string;
  input: unknown;
  output: unknown;
  outcome: ExperienceOutcome;
  durationMs: number;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface ExperienceQuery {
  toolName?: string;
  outcome?: ExperienceOutcome;
  since?: string;
  limit?: number;
}
