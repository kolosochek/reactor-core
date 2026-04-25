// src/types/domain.ts

export type ToolCategory =
  | 'search'
  | 'query'
  | 'database'
  | 'collection'
  | 'processing'
  | 'transformation'
  | 'aggregation';

// ─────────────────────────────────────────────────────────────────────────────
// DOMAIN CONTEXT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Constraint type definition for domain parameters.
 */
export interface ConstraintDef {
  type: 'number' | 'string' | 'enum' | 'boolean';
  /** Allowed values for enum type */
  values?: string[];
  /** Value range for number type */
  range?: { min?: number; max?: number };
  /** Human-readable description */
  description?: string;
  /** Default value when not specified by user */
  default?: unknown;
}

/**
 * Domain paradigm: explanatory context for tool selection.
 *
 * Unlike prescriptive rules (lists of preferred tools), paradigm explains WHY
 * certain approaches are better, allowing LLM to apply reasoning to new situations.
 */
export interface DomainParadigm {
  /**
   * Core principles that guide tool selection.
   * Each principle is a self-contained explanation, not a rule.
   */
  principles: Record<string, string>;

  /**
   * Overall rationale explaining the domain's approach.
   * Provides context for LLM to understand tool selection philosophy.
   */
  rationale: string;

  /**
   * Concrete examples grounding abstract principles.
   * Helps LLM understand how to apply principles in practice.
   */
  examples: Array<{
    scenario: string;
    analysis: string;
    guidance: string;
  }>;
}

/**
 * Domain description for scenario interpretation.
 *
 * Defines the vocabulary, actions, and constraints available in a specific domain.
 */
export interface DomainContext {
  type: 'domain';
  /** Domain identifier (e.g., "finance", "hr", "ecommerce") */
  domain: string;
  /** Human-readable description of the domain */
  description: string;
  /** Available entity types in this domain */
  entities: string[];
  /** Possible actions/intents */
  actions: string[];
  /** Known constraint types with their definitions */
  constraints: Record<string, ConstraintDef>;
  /**
   * Domain paradigm for tool selection.
   *
   * Explanatory (not prescriptive): explains WHY certain approaches are preferred,
   * allowing LLM to apply reasoning rather than following lists.
   */
  paradigm?: DomainParadigm;
}

// ─────────────────────────────────────────────────────────────────────────────
// SCENARIO INPUT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Execution options for scenario.
 */
export interface ScenarioOptions {
  /** Require human approval before execution */
  requireApproval?: boolean;
  /** Maximum tools to generate if missing */
  maxNewTools?: number;
  /** Preferred execution mode */
  mode?: 'eager' | 'lazy';
  /** Timeout in milliseconds */
  timeout?: number;
  /** Force LLM to explicitly evaluate existing plan before proceeding */
  requireEvaluation?: boolean;
  /**
   * Timeout for plan approval in lazy mode (ms).
   * If set, plan auto-approves after timeout.
   * Default: 0 (auto-approve immediately)
   */
  planApprovalTimeout?: number;
}

/**
 * User input for scenario execution.
 *
 * Contains the natural language query and optional hints
 * to guide interpretation.
 */
export interface ScenarioInput {
  type: 'input';
  /** Natural language query */
  query: string;
  /** Optional structured hints to guide interpretation */
  hints?: Record<string, unknown>;
  /** Execution preferences */
  options?: ScenarioOptions;
}

// ─────────────────────────────────────────────────────────────────────────────
// INTENT INTERPRETATION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Alternative interpretation of user intent.
 */
export interface IntentAlternative {
  /** Alternative action */
  action: string;
  /** Alternative subject */
  subject: string;
  /** Confidence score 0-1 */
  confidence: number;
}

/**
 * Result of intent interpretation (LLM-generated).
 *
 * Represents the structured understanding of what the user
 * wants to accomplish.
 */
export interface InterpretedIntent {
  /** Detected domain */
  domain: string;
  /** Primary action type (e.g., "search", "analyze", "collect") */
  action: string;
  /** Subject of the action (what entity) */
  subject: string;
  /** Extracted constraints from query */
  constraints: Record<string, unknown>;
  /** LLM's reasoning about interpretation */
  reasoning: string;
  /** Confidence score 0-1 */
  confidence: number;
  /** Alternative interpretations if ambiguous */
  alternatives?: IntentAlternative[];
}

// ─────────────────────────────────────────────────────────────────────────────
// CAPABILITY MAPPING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Capability requirement derived from intent.
 *
 * Maps an intent action to required tool capabilities.
 */
export interface RequiredCapability {
  /** Capability name (maps to tool) */
  name: string;
  /** Why this capability is needed */
  reason: string;
  /** Is it critical or optional */
  priority: 'critical' | 'optional';
  /** Expected input/output shape */
  signature: {
    input: Record<string, unknown>;
    output: Record<string, unknown>;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// EXECUTION TRACE
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Record of a single tool execution during scenario.
 */
export interface TraceEntry {
  /** Tool name */
  tool: string;
  /** Execution mode used */
  mode: 'explicit' | 'latent';
  /** Execution duration in milliseconds */
  duration: number;
  /** Whether execution succeeded */
  success: boolean;
  /** Error message if failed */
  error?: string;
  /** Input parameters passed to the tool */
  input?: Record<string, unknown>;
  /** Output returned from the tool */
  output?: unknown;
}

// ─────────────────────────────────────────────────────────────────────────────
// RECOVERY
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Recovery suggestion when results are insufficient.
 */
export interface RecoverySuggestion {
  /** Action type (collect, enrich, expand) */
  action: string;
  /** Tool to use for recovery */
  tool: string;
  /** Parameters for the tool */
  params?: Record<string, unknown>;
  /** Human-readable description */
  description: string;
  /** Estimated impact (high, medium, low) */
  impact: 'high' | 'medium' | 'low';
}

/**
 * Recovery analysis result.
 */
export interface RecoveryInfo {
  /** Whether recovery is needed */
  needed: boolean;
  /** Reason code for empty results */
  reason: 'no_data' | 'unsupported_location' | 'too_restrictive' | 'stale_data' | 'none';
  /** Human-readable explanation */
  explanation: string;
  /** Suggested recovery actions */
  suggestions: RecoverySuggestion[];
}

// ─────────────────────────────────────────────────────────────────────────────
// SCENARIO RESULT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Tool usage breakdown in scenario result.
 */
export interface ToolUsage {
  /** Tools that had Activity (explicit execution) */
  explicit: string[];
  /** Tools without Activity (latent execution via LLM) */
  latent: string[];
  /** Tools that were generated on-the-fly */
  generated: string[];
}

/**
 * Generated plan structure.
 */
export interface ScenarioPlan {
  /** Ordered tool calls forming the plan */
  calls: Array<{ _tool: string; [key: string]: unknown }>;
  /** LLM reasoning about the plan */
  reasoning: string;
}

/**
 * Full scenario execution result.
 *
 * Contains everything about how the scenario was interpreted,
 * planned, and executed.
 */
export interface ScenarioResult<T = unknown> {
  /** Execution status */
  status?: 'completed' | 'rejected' | 'aborted';
  /** Original query */
  query: string;
  /** Interpreted intent */
  intent: InterpretedIntent;
  /** Dynamically generated plan */
  plan: ScenarioPlan;
  /** Tool usage breakdown */
  tools: ToolUsage;
  /** Execution trace for debugging */
  trace: TraceEntry[];
  /** Final output */
  output: T;
  /** Total execution time in milliseconds */
  duration: number;
  /** Reference to stored Idea (if storage enabled) */
  ideaRef?: string;
  /** Abort reason (when status is 'aborted') */
  abortReason?: string;
  /** Prediction alternatives (when status is 'aborted') */
  alternatives?: Array<{
    description: string;
    estimatedSuccessProbability: number;
  }>;
  /** Number of execution iterations */
  iterations?: number;
  /**
   * Plan evolution history.
   * Typed as unknown[] to avoid coupling to Reactor internals.
   */
  planHistory?: unknown[];
}
