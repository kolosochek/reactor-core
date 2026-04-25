/**
 * Message Types for Idea Triplet
 *
 * Per docs/acts/001_agent_request.md - Context is an array of Message objects.
 * Each Message has a type and role, following the protocol specification.
 *
 * Message types:
 * - meta: Identity (domain, path, version, branches) per docs/acts/016_agent_meta.md
 * - input: Structured prompt per docs/acts/006_agent_input.md
 * - state: Persistent state per docs/acts/009_agent_state.md
 * - plan: Committed plan per docs/acts/012_agent_plan.md
 * - data: Arbitrary data per docs/acts/005_agent_data.md
 */

import type { JSONSchema7 } from 'json-schema';

/**
 * Base message structure.
 * All messages can optionally specify a role for LLM context.
 */
export interface BaseMessage {
  role?: 'system' | 'user' | 'assistant';
}

/**
 * Meta object for Idea identity.
 * Per docs/acts/016_agent_meta.md - provides stable, machine-readable identity.
 */
export interface IdeaMeta {
  /** Domain identifier (e.g., "reactor.proptech") */
  domain: string;
  /** Path within domain (e.g., "/scenarios/search-123") */
  path: string;
  /** Hierarchical version (e.g., "1.2.3" or "1.2.staging.1") */
  version: string;
  /** Branch associations (e.g., ["main"] or ["main", "feature-x"]) */
  branches: string[];
  /** Creation timestamp (ISO 8601) */
  createdAt: string;
  /** Reference to parent version (for lineage tracking) */
  parentRef?: string;
}

/**
 * Meta message - identity anchor for Ideas.
 * Per docs/acts/016_agent_meta.md:26 - appears in context to inform LLM of current identity.
 */
export interface MetaMessage extends BaseMessage {
  type: 'meta';
  meta: IdeaMeta;
}

/**
 * Input message - structured prompt for Request.
 * Per docs/acts/006_agent_input.md - transforms Request into reusable function-like component.
 */
export interface InputMessage extends BaseMessage {
  type: 'input';
  /** Concrete data object that conforms to schema */
  input: unknown;
  /** JSON Schema defining structure of input */
  schema?: JSONSchema7;
}

/**
 * State message - persistent state between ticks.
 * Per docs/acts/009_agent_state.md - shared scratchpad for Tools.
 */
export interface StateMessage extends BaseMessage {
  type: 'state';
  /** Current state data */
  state: unknown;
  /** JSON Schema defining state structure */
  schema?: JSONSchema7;
}

/**
 * Plan message - committed plan from previous tick.
 * Per docs/acts/012_agent_plan.md - strategic plan as data-flow graph.
 */
export interface PlanMessage extends BaseMessage {
  type: 'plan';
  /** The committed plan */
  plan: Plan;
}

/**
 * Data message - arbitrary data with schema.
 * Per docs/acts/005_agent_data.md - presents data and its meaning to LLM.
 */
export interface DataMessage extends BaseMessage {
  type: 'data';
  /** The data content */
  data: unknown;
  /** JSON Schema defining data structure */
  schema?: JSONSchema7;
  /** Optional kind discriminator for specialized handling */
  kind?: string;
  /**
   * Original Tool Call that generated this output.
   * Per docs/acts/008_agent_output.md:26 - provides auditable trail.
   */
  _call?: { _tool: string; [key: string]: unknown };
  /**
   * ISO timestamp of when the output was written.
   * Per docs/acts/008_agent_output.md:27
   */
  _date?: string;
  /**
   * Method for combining this data with existing data.
   * Per docs/acts/008_agent_output.md:28
   */
  _outputMethod?: 'set' | 'merge' | 'assign' | 'push' | 'concat';
}

/**
 * Union type for all message types.
 * This is what goes into context array.
 */
export type Message =
  | MetaMessage
  | InputMessage
  | StateMessage
  | PlanMessage
  | DataMessage;

/**
 * Plan structure for PlanMessage.
 * Per docs/acts/012_agent_plan.md - data-flow graph of Tool Calls.
 */
export interface Plan {
  title: string;
  description: string;
  /** Array of Tool Calls forming the DAG */
  calls: Array<PlanCall>;
  /** Explicit data flow edges between calls */
  dataFlow?: Array<DataFlowEdge>;
  /** LLM reasoning for this plan */
  reasoning: string;
  /** Plan lifecycle phase */
  phase?: 'freeform' | 'specified' | 'resolved' | 'committed';
  /** Tags for categorization */
  tags?: string[];
}

/**
 * A single call in a Plan.
 */
export interface PlanCall {
  /** Tool name to invoke */
  _tool: string;
  /** Output path for result storage */
  _outputPath?: string;
  /** Additional parameters */
  [key: string]: unknown;
}

/**
 * Data flow edge between calls.
 */
export interface DataFlowEdge {
  from: { call: number; path: string };
  to: { call: number; path: string };
}

/**
 * Type guard for MetaMessage.
 */
export function isMetaMessage(msg: Message): msg is MetaMessage {
  return msg.type === 'meta';
}

/**
 * Type guard for InputMessage.
 */
export function isInputMessage(msg: Message): msg is InputMessage {
  return msg.type === 'input';
}

/**
 * Type guard for StateMessage.
 */
export function isStateMessage(msg: Message): msg is StateMessage {
  return msg.type === 'state';
}

/**
 * Type guard for PlanMessage.
 */
export function isPlanMessage(msg: Message): msg is PlanMessage {
  return msg.type === 'plan';
}

/**
 * Type guard for DataMessage.
 */
export function isDataMessage(msg: Message): msg is DataMessage {
  return msg.type === 'data';
}

/**
 * Extract Meta from context array.
 * Returns undefined if no MetaMessage found.
 */
export function extractMeta(context: Message[]): IdeaMeta | undefined {
  const metaMsg = context.find(isMetaMessage);
  return metaMsg?.meta;
}

/**
 * Extract Input from context array.
 * Returns undefined if no InputMessage found.
 */
export function extractInput(context: Message[]): unknown | undefined {
  const inputMsg = context.find(isInputMessage);
  return inputMsg?.input;
}

/**
 * Extract State from context array.
 * Returns undefined if no StateMessage found.
 */
export function extractState(context: Message[]): unknown | undefined {
  const stateMsg = context.find(isStateMessage);
  return stateMsg?.state;
}

/**
 * Extract Plan from context array.
 * Returns undefined if no PlanMessage found.
 */
export function extractPlan(context: Message[]): Plan | undefined {
  const planMsg = context.find(isPlanMessage);
  return planMsg?.plan;
}
