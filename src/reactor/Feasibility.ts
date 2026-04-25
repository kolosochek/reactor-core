/**
 * Feasibility Assessment Module
 *
 * Implements the assessment phase for Agent Tool Feasibility.
 * Based on docs/acts/012_agent_plan.md (Lazy Mode) and
 * docs/acts/003_agent_activity.md (Activity Resolution).
 *
 * This module analyzes a generated plan to determine:
 * - Which tools are explicit (have Activity) vs latent (LLM-generated)
 * - Whether the task is feasible with available tools
 * - What capabilities are missing and need new tools
 *
 * Extended with constraint feasibility (Phase 3b) per docs/acts/107_concept_lessons.md:
 * - Which user constraints can be applied as database filters
 * - Alternatives for unsupported constraints
 * - Warnings for LLM about constraint limitations
 */

// TODO(reactor-core-extraction): re-enable when Reactor.ts is ported (later task)
// import type { ToolCall } from "./Reactor.js";

// Inlined from Reactor.ts until Reactor.ts is ported
export interface ToolCall {
  _tool: string;
  _outputPath?: string;
  _outputMethod?: string;
  [key: string]: unknown;
}

// TODO(reactor-core-extraction): re-enable when ../domains/schema-metadata is ported
// import type {
//   DomainSchemaMetadata,
//   ConstraintFeasibility,
// } from "../domains/schema-metadata.js";

// ─────────────────────────────────────────────────────────────────────────────
// Inlined from ../domains/schema-metadata.ts
// TODO(reactor-core-extraction): move to a dedicated file when domains/ is ported
// ─────────────────────────────────────────────────────────────────────────────

/**
 * How a user constraint maps to database queries.
 */
export type ConstraintMappingType =
  | 'direct'
  | 'derivable'
  | 'approximable'
  | 'unsupported';

export interface ConstraintMapping {
  constraintName: string;
  columnName: string | null;
  mappingType: ConstraintMappingType;
  searchColumns?: string[];
  fallbackFilter?: Record<string, unknown>;
  alternative?: string;
}

export interface DomainSchemaMetadata {
  domain: string;
  mappings: ConstraintMapping[];
  searchableColumns: string[];
}

export interface ConstraintFeasibility {
  supported: string[];
  derivable: Array<{ name: string; via: string }>;
  approximable: Array<{ name: string; fallback: Record<string, unknown> }>;
  unsupported: Array<{ name: string; alternative: string }>;
  warnings: string[];
  feasible: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Result of planning phase (Lazy Mode)
 * LLM generates a plan without executing
 */
export interface PlanResult {
  /** Tool calls that would be made */
  calls: ToolCall[];
  /** LLM's reasoning about the plan */
  reasoning: string;
}

/**
 * Suggested schema for a new tool
 * Returned when missing capabilities are detected
 */
export interface SuggestedTool {
  /** Tool name in camelCase */
  name: string;
  /** Human-readable description */
  description: string;
  /** JSON Schema for the tool */
  schema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

/**
 * Feasibility Assessment Result
 *
 * Returned by assessPlan() to indicate whether a task
 * can be completed with available tools.
 */
export interface FeasibilityAssessment {
  /**
   * Whether the task can be completed with available tools.
   * false if any required tool is not registered.
   */
  feasible: boolean;

  /**
   * Confidence level based on tool availability:
   * - 'high': All tools have explicit Activity (deterministic)
   * - 'medium': Some tools require latent execution (LLM-dependent)
   * - 'low': Critical capabilities are missing
   */
  confidence: "high" | "medium" | "low";

  /** Tools with registered Activity (explicit execution) */
  explicitTools: string[];

  /** Tools without Activity (latent execution via LLM) */
  latentTools: string[];

  /**
   * Tool names that were requested but not registered.
   * These represent missing capabilities.
   */
  missingCapabilities: string[];

  /**
   * Suggested schemas for new tools to fill capability gaps.
   * Only populated when missingCapabilities is non-empty.
   */
  suggestedNewTools?: SuggestedTool[];

  /** The generated plan (tool calls) */
  plan: ToolCall[];

  /** LLM's reasoning about the plan */
  reasoning: string;
}

/**
 * Assess a generated plan to determine feasibility.
 *
 * Implements the assessment phase per docs/acts/003_agent_activity.md:82-86:
 * 1. Explicit `_activity` field → explicit
 * 2. Same-name Activity registered → explicit (auto-bind)
 * 3. No matching Activity → latent
 * 4. Tool not registered → missing capability
 *
 * @param plan - The plan generated in Lazy Mode
 * @param registeredTools - Names of registered Tool schemas
 * @param registeredActivities - Names of registered Activity functions
 * @returns FeasibilityAssessment with confidence level and tool classification
 */
export function assessPlan(
  plan: PlanResult,
  registeredTools: string[],
  registeredActivities: string[]
): FeasibilityAssessment {
  const explicitTools: string[] = [];
  const latentTools: string[] = [];
  const unknownTools: string[] = [];

  // Deduplicate tool names from plan
  const toolsInPlan = new Set<string>();
  for (const call of plan.calls) {
    if (call._tool) {
      toolsInPlan.add(call._tool);
    }
  }

  // Classify each tool
  for (const toolName of toolsInPlan) {
    if (!registeredTools.includes(toolName)) {
      // Tool not registered at all
      unknownTools.push(toolName);
    } else if (registeredActivities.includes(toolName)) {
      // Tool has registered Activity → explicit
      explicitTools.push(toolName);
    } else {
      // Tool registered but no Activity → latent
      latentTools.push(toolName);
    }
  }

  // Determine feasibility and confidence
  // Feasible only if all tools are registered (explicit or latent)
  const feasible = unknownTools.length === 0;

  let confidence: "high" | "medium" | "low";
  if (!feasible) {
    // Missing capabilities → low confidence
    confidence = "low";
  } else if (latentTools.length > 0) {
    // Has latent tools → medium confidence
    confidence = "medium";
  } else {
    // All explicit → high confidence
    confidence = "high";
  }

  return {
    feasible,
    confidence,
    explicitTools,
    latentTools,
    missingCapabilities: unknownTools,
    plan: plan.calls,
    reasoning: plan.reasoning,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Constraint Feasibility Assessment (Phase 3b)
// ─────────────────────────────────────────────────────────────────────────────

/** Meta-constraints that are not user-facing filters */
const META_CONSTRAINTS = ['limit', 'page', 'offset', 'sortBy', 'orderBy'];

/**
 * Assess constraint feasibility against schema metadata.
 *
 * Per docs/acts/107_concept_lessons.md - R5 Cycle Phase 3:
 * Determines which user constraints from InterpretedIntent can be
 * applied as database filters and which need alternatives.
 *
 * @param constraints - User constraints from InterpretedIntent
 * @param schemaMetadata - Domain schema metadata with constraint mappings
 * @returns ConstraintFeasibility with categorized constraints and warnings
 */
export function assessConstraints(
  constraints: Record<string, unknown>,
  schemaMetadata: DomainSchemaMetadata | undefined
): ConstraintFeasibility {
  const result: ConstraintFeasibility = {
    supported: [],
    derivable: [],
    approximable: [],
    unsupported: [],
    warnings: [],
    feasible: true,
  };

  // No schema metadata = all constraints are unknown
  if (!schemaMetadata) {
    for (const [key, value] of Object.entries(constraints)) {
      if (value === undefined || value === null) continue;
      if (META_CONSTRAINTS.includes(key)) continue;

      result.unsupported.push({
        name: key,
        alternative: 'No schema metadata available for domain',
      });
      result.warnings.push(`"${key}": Unknown (no schema metadata)`);
    }
    return result;
  }

  // Assess each constraint against schema mappings
  for (const [key, value] of Object.entries(constraints)) {
    // Skip empty values and meta-constraints
    if (value === undefined || value === null) continue;
    if (META_CONSTRAINTS.includes(key)) continue;

    // Find mapping for this constraint (case-insensitive)
    const mapping = schemaMetadata.mappings.find(
      (m) => m.constraintName.toLowerCase() === key.toLowerCase()
    );

    if (!mapping) {
      // Unknown constraint
      result.unsupported.push({
        name: key,
        alternative: 'Unknown constraint - will be ignored',
      });
      result.warnings.push(`"${key}": Unknown constraint, will be ignored`);
      continue;
    }

    // Categorize by mapping type
    switch (mapping.mappingType) {
      case 'direct':
        result.supported.push(key);
        break;

      case 'derivable':
        result.derivable.push({
          name: key,
          via: mapping.searchColumns
            ? `Search in ${mapping.searchColumns.join(', ')}`
            : 'Text search',
        });
        break;

      case 'approximable':
        result.approximable.push({
          name: key,
          fallback: mapping.fallbackFilter ?? {},
        });
        if (mapping.alternative) {
          result.warnings.push(`"${key}": ${mapping.alternative}`);
        }
        break;

      case 'unsupported':
        result.unsupported.push({
          name: key,
          alternative: mapping.alternative ?? 'Not supported',
        });
        result.warnings.push(`"${key}": ${mapping.alternative ?? 'Not supported'}`);
        break;
    }
  }

  return result;
}
