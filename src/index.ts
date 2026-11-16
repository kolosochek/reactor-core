// src/index.ts
// Public package surface for @dkolosovsky/reactor-core.

// Reactor + Idea API
export { Reactor, MissingDomainError } from './reactor/Reactor.js';
export type { ReactorConfig } from './reactor/Reactor.js';
export { IdeaBuilder, createMeta } from './reactor/IdeaBuilder.js';

// Plan helpers (adapter-side presets)
export { PlanBuilder, Plans, getPlan, listPlans } from './reactor/Plan.js';

// Types barrel (interfaces, type guards, message extractors)
export * from './types/index.js';

// Repositories ref-impl
export { InMemoryRepositories } from './repositories/index.js';

// LLM ref-impl
export { createOpenRouter } from './llm/index.js';
export type { OpenRouterConfig } from './llm/index.js';
