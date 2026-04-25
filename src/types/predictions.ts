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
