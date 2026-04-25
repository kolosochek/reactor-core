/**
 * Scenario Execution Types
 *
 * Defines types for autonomous intent-driven Reactor execution.
 * Scenario is a special form of Idea where domain description
 * in context generates the schema.
 *
 * Based on docs/acts/103_concept_ideator.md and docs/acts/303_ideator_reactor.md
 */

// ─────────────────────────────────────────────────────────────────────────────
// DOMAIN CONTEXT TYPES (sourced from types/domain.ts)
// ─────────────────────────────────────────────────────────────────────────────

import type {
  DomainContext,
  DomainParadigm,
  ConstraintDef,
  RequiredCapability,
  InterpretedIntent,
  ScenarioInput,
  ScenarioResult,
  ScenarioOptions,
  IntentAlternative,
  TraceEntry,
  RecoverySuggestion,
  RecoveryInfo,
  ToolUsage,
  ScenarioPlan,
} from '../types/domain.js';

// Re-export for back-compat
export type {
  DomainContext,
  DomainParadigm,
  ConstraintDef,
  RequiredCapability,
  InterpretedIntent,
  ScenarioInput,
  ScenarioResult,
  ScenarioOptions,
  IntentAlternative,
  TraceEntry,
  RecoverySuggestion,
  RecoveryInfo,
  ToolUsage,
  ScenarioPlan,
} from '../types/domain.js';

// ─────────────────────────────────────────────────────────────────────────────
// REACTOR TYPES
// ─────────────────────────────────────────────────────────────────────────────

// ToolCall is inlined in Feasibility.ts; re-use from there
import type { ToolCall } from './Feasibility.js';
export type { ToolCall };

// TODO(reactor-core-extraction): re-enable when Reactor.ts is ported (later task)
// import type { PlanSnapshot, ToolCallRecord } from './Reactor.js';

/**
 * Record of a tool call execution.
 * Inlined from Reactor.ts until Reactor.ts is ported.
 */
export interface ToolCallRecord {
  tool: string;
  params: Record<string, unknown>;
  result: unknown;
  error?: string;
  executionMode: 'explicit' | 'latent';
  timestamp: Date;
}

/**
 * Snapshot of plan state at a specific iteration.
 * Inlined from Reactor.ts until Reactor.ts is ported.
 * Typed as unknown-based to avoid coupling to Reactor internals.
 */
export interface PlanSnapshot {
  /** Iteration number when this plan was generated */
  iteration: number;
  /** Planned tool calls with their execution status */
  calls: Array<{ call: ToolCall; status: 'pending' | 'executed' | 'skipped' }>;
  /** LLM's reasoning for this plan */
  reasoning?: string;
  /** Timestamp when plan was generated */
  timestamp: Date;
  /** Plan phase: initial generation or re-evaluation */
  phase: 'initial' | 're-evaluation' | 'adjustment';
  /** Number of calls that were executed */
  executedCount: number;
  /** Number of calls that were skipped (rejected by confirm) */
  skippedCount: number;
  /** Lessons extracted at this tick (LLM-generated) */
  lessons?: unknown;
}

// ─────────────────────────────────────────────────────────────────────────────
// UNIFIED EXECUTE API (per unified-reactor-api plan)
// ─────────────────────────────────────────────────────────────────────────────

import type { BatchPlan, StepResult } from './Plan.js';
import type { JSONSchema7 } from 'json-schema';

/**
 * Direct execution mode options.
 *
 * Use when:
 * - You have a specific task and know the output schema
 * - CLI automation with predefined schemas
 * - Testing specific tool behaviors
 */
export interface DirectExecutionOptions<T extends JSONSchema7 = JSONSchema7> {
  mode: 'direct';
  /** Task description for the agent */
  task: string;
  /** Expected output schema */
  schema: T;
  /** Optional domain context for tool selection hints */
  domain?: DomainContext;
  /** Optional initial plan (pre-computed tool sequence) */
  initialPlan?: ToolCall[];
}

/**
 * Scenario execution mode options.
 *
 * Use when:
 * - User provides natural language query
 * - Intent needs to be interpreted
 * - Schema should be derived dynamically
 * - Full observability (trace, recovery) is needed
 */
export interface ScenarioExecutionOptions {
  mode: 'scenario';
  /** Domain context with vocabulary and constraints */
  domain: DomainContext;
  /** User's natural language input */
  input: ScenarioInput;
  /** Mapping of actions to required capabilities */
  capabilityMap: Record<string, RequiredCapability[]>;
}

/**
 * Batch execution mode options.
 *
 * Use when:
 * - Executing predetermined plan without LLM
 * - CLI batch automation
 * - Running fixed tool sequences
 */
export interface BatchExecutionOptions {
  mode: 'batch';
  /** Pre-defined execution plan */
  plan: BatchPlan;
}

/**
 * Unified execution options (discriminated union).
 *
 * Single entry point for all Reactor executions:
 * - 'direct': Agent loop with explicit schema (replaces run())
 * - 'scenario': Full 8-phase pipeline (replaces executeScenario())
 * - 'batch': Predetermined plan without LLM (replaces executePlan())
 */
export type ExecuteOptions<T extends JSONSchema7 = JSONSchema7> =
  | DirectExecutionOptions<T>
  | ScenarioExecutionOptions
  | BatchExecutionOptions;

// ─────────────────────────────────────────────────────────────────────────────
// UNIFIED RESULT TYPES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Base execution result (common fields).
 */
export interface BaseExecutionResult<T = unknown> {
  /** Final output value */
  output: T;
  /** Total execution time in milliseconds */
  duration: number;
  /** Number of agent iterations */
  iterations: number;
  /** Reference to stored Idea (if storage enabled) */
  ideaRef?: string;
  /** Plan evolution history */
  planHistory?: PlanSnapshot[];
}

/**
 * Direct execution result.
 * Returned when mode: 'direct'.
 */
export interface DirectExecutionResult<T = unknown> extends BaseExecutionResult<T> {
  mode: 'direct';
  /** Final state after execution */
  state: Record<string, unknown>;
  /** Execution history (tool calls made) */
  history: ToolCallRecord[];
}

/**
 * Scenario execution result.
 * Returned when mode: 'scenario'.
 */
export interface ScenarioExecutionResult<T = unknown> extends BaseExecutionResult<T> {
  mode: 'scenario';
  /** Execution status */
  status: 'completed' | 'rejected' | 'aborted';
  /** Original query */
  query: string;
  /** Interpreted intent */
  intent: InterpretedIntent;
  /** Generated execution plan */
  plan: ScenarioPlan;
  /** Tool usage breakdown */
  tools: ToolUsage;
  /** Execution trace for debugging */
  trace: TraceEntry[];
  /** Recovery analysis (if results insufficient) */
  recovery?: RecoveryInfo;
  /** Abort reason (when status is 'aborted') */
  abortReason?: string;
  /** Prediction alternatives (when status is 'aborted') */
  alternatives?: Array<{
    description: string;
    estimatedSuccessProbability: number;
  }>;
}

/**
 * Batch execution result.
 * Returned when mode: 'batch'.
 */
export interface BatchExecutionResult<T = unknown> extends BaseExecutionResult<T> {
  mode: 'batch';
  /** Final state after execution */
  state: Record<string, unknown>;
  /** Execution history (tool calls made) */
  history: ToolCallRecord[];
  /** Results of each plan step */
  stepResults: StepResult[];
}

/**
 * Unified execution result (discriminated union).
 *
 * Use result.mode to narrow the type:
 * ```typescript
 * if (result.mode === 'scenario') {
 *   console.log(result.intent); // TypeScript knows this is ScenarioExecutionResult
 * }
 * ```
 */
export type ExecutionResult<T = unknown> =
  | DirectExecutionResult<T>
  | ScenarioExecutionResult<T>
  | BatchExecutionResult<T>;
