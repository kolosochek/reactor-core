// src/types/repositories.ts
import type { Idea, Solution } from './idea.js';
import type { IdeaMeta } from './messages.js';
import type { Lesson, LessonsQuery } from './lessons.js';
import type { ExperienceRecord, ExperienceQuery } from './experience.js';
import type { Prediction, PredictionsQuery } from './predictions.js';
import type { ToolMetrics, ToolClassification } from './tools.js';

export interface LessonsRepository {
  list(query: LessonsQuery): Promise<Lesson[]>;
  upsert(lesson: Lesson): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface ExperienceRepository {
  append(record: ExperienceRecord): Promise<void>;
  list(query: ExperienceQuery): Promise<ExperienceRecord[]>;
}

export interface IdeaRepository {
  save(idea: Idea, solution: Solution | null): Promise<string>;
  load(id: string): Promise<{ idea: Idea; solution: Solution | null } | null>;
  list(query: IdeasQuery): Promise<Array<{ id: string; meta: IdeaMeta }>>;
}

export interface IdeasQuery {
  domain?: string;
  hasSolution?: boolean;
  since?: string;
  limit?: number;
}

export interface PredictionsRepository {
  save(prediction: Prediction): Promise<void>;
  list(query: PredictionsQuery): Promise<Prediction[]>;
}

export interface ToolsQuery {
  domain?: string;
  classification?: ToolClassification;
  minSuccessRate?: number;
  minTotalExecutions?: number;
  capabilityName?: string;
  limit?: number;
}

export interface ToolsRepository {
  list(query?: ToolsQuery): Promise<ToolMetrics[]>;
  get(toolRef: string): Promise<ToolMetrics | null>;
  upsert(metric: ToolMetrics): Promise<void>;
}

export interface RepositoriesProvider {
  lessons: LessonsRepository;
  experience: ExperienceRepository;
  ideas: IdeaRepository;
  predictions: PredictionsRepository;
  tools: ToolsRepository;
}
