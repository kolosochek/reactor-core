// src/types/adapter.ts
import type { JSONSchema7 } from 'json-schema';
import type { LLMProvider } from './llm.js';
import type { DomainContext, ToolCategory } from './domain.js';
import type { RepositoriesProvider } from './repositories.js';
import type { Lesson } from './lessons.js';

export interface Tool {
  name: string;
  description: string;
  category: ToolCategory;
  type?: 'explicit' | 'latent';
  inputSchema?: JSONSchema7;
  outputSchema?: JSONSchema7;
}

export interface ProgressEvent {
  type: string;
  payload: unknown;
}

export interface ActivityContext {
  onProgress?: (event: ProgressEvent) => void;
  signal?: AbortSignal;
  state: Record<string, unknown>;
  llm: LLMProvider;
}

export type Activity = (input: unknown, ctx: ActivityContext) => Promise<unknown>;

export interface Plan {
  name: string;
  description?: string;
  steps: PlanStep[];
}

export interface PlanStep {
  id: string;
  tool: string;
  input: Record<string, unknown>;
  dependsOn?: string[];
  condition?: PlanCondition;
}

export type PlanCondition =
  | { type: 'always' }
  | { type: 'after'; ref: string; status: 'success' | 'failure' };

export interface Adapter {
  name: string;
  version: string;
  tools: Tool[];
  activities: Record<string, Activity>;
  domain?: DomainContext;
  plans?: Plan[];
  repositories?: RepositoriesProvider;
  seedLessons?: Lesson[];
}
