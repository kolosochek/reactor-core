/**
 * Capability Mapper
 *
 * Maps intents to required capabilities and assesses
 * tool availability for scenario execution.
 */

import type { Schema } from '@augceo/schemistry';
import type { InterpretedIntent, RequiredCapability } from '../../types/index.js';

/**
 * Result of capability assessment.
 */
export interface CapabilityAssessment {
  /** Required capabilities for this intent */
  required: RequiredCapability[];
  /** Available as explicit (with Activity) */
  explicit: string[];
  /** Available as latent (schema only, LLM executes) */
  latent: string[];
  /** Not available, need to generate */
  missing: string[];
  /** Overall feasibility */
  feasible: boolean;
  /**
   * Confidence based on tool availability:
   * - 'high': All tools have Activity (deterministic)
   * - 'medium': Some tools require latent execution
   * - 'low': Critical capabilities are missing
   */
  confidence: 'high' | 'medium' | 'low';
}

/**
 * Map intent to required capabilities and assess availability.
 *
 * Analyzes what tools are needed for an intent and categorizes
 * them as explicit (has Activity), latent (schema only), or missing.
 *
 * @param intent - Interpreted user intent
 * @param capabilityMap - Domain's capability mapping
 * @param registeredTools - Names of registered tool schemas
 * @param registeredActivities - Names of registered Activity functions
 * @returns Capability assessment with availability breakdown
 */
export function mapCapabilities(
  intent: InterpretedIntent,
  capabilityMap: Record<string, RequiredCapability[]>,
  registeredTools: string[],
  registeredActivities: string[]
): CapabilityAssessment {
  // Get required capabilities for this action
  const required = capabilityMap[intent.action] || [];

  const explicit: string[] = [];
  const latent: string[] = [];
  const missing: string[] = [];

  // Classify each required capability
  for (const cap of required) {
    if (registeredActivities.includes(cap.name)) {
      // Has Activity -> explicit execution (fast, deterministic)
      explicit.push(cap.name);
    } else if (registeredTools.includes(cap.name)) {
      // Has schema but no Activity -> latent execution (LLM generates)
      latent.push(cap.name);
    } else {
      // Not registered at all -> need to generate
      missing.push(cap.name);
    }
  }

  // Determine feasibility based on critical capabilities
  const criticalMissing = required
    .filter((r) => r.priority === 'critical')
    .filter((r) => missing.includes(r.name));

  const feasible = criticalMissing.length === 0;

  // Determine confidence level
  let confidence: 'high' | 'medium' | 'low';

  if (!feasible) {
    // Critical capabilities missing
    confidence = 'low';
  } else if (latent.length > 0 || missing.length > 0) {
    // Some non-critical tools missing or latent
    confidence = 'medium';
  } else {
    // All tools have Activities
    confidence = 'high';
  }

  return {
    required,
    explicit,
    latent,
    missing,
    feasible,
    confidence,
  };
}

/**
 * Convert simple type string to JSON Schema property.
 * Ensures 'object' types have non-empty properties for Vertex AI compatibility.
 *
 * @param type - Type string (e.g., 'string', 'number', 'object', 'array')
 * @param key - Property name (used for description)
 * @returns JSON Schema property definition
 */
function typeToSchemaProperty(type: string, key: string): Record<string, unknown> {
  if (type === 'object') {
    // Vertex AI requires object types to have non-empty properties
    return {
      type: 'object',
      properties: {
        _value: { type: 'string', description: `Value for ${key}` },
      },
      additionalProperties: true,
      description: `Object containing ${key} data`,
    };
  }

  if (type === 'array') {
    return {
      type: 'array',
      items: { type: 'string' },
      description: `Array of ${key} items`,
    };
  }

  return { type };
}

/**
 * Generate a tool schema for a missing capability.
 *
 * Creates a schema that can be used for latent execution,
 * where the LLM will generate the output.
 *
 * Note: Ensures all object types have non-empty properties
 * for Vertex AI (Gemini) compatibility.
 *
 * @param capability - Required capability definition
 * @returns Schema for the tool
 */
export function generateToolSchema(capability: RequiredCapability): Schema {
  // Build input properties from signature
  const inputProps: Record<string, unknown> = {};
  for (const [key, type] of Object.entries(capability.signature.input)) {
    inputProps[key] = typeToSchemaProperty(String(type), key);
  }

  // Build output properties from signature
  const outputProps: Record<string, unknown> = {};
  for (const [key, type] of Object.entries(capability.signature.output)) {
    outputProps[key] = typeToSchemaProperty(String(type), key);
  }

  return {
    type: 'object',
    description: capability.reason,
    properties: {
      _tool: {
        type: 'string',
        const: capability.name,
      },
      // Per docs/acts/008_agent_output.md:53-67 - Prescribed Path
      // _outputPath is REQUIRED to ensure dataflow between tools
      _outputPath: {
        type: 'string',
        pattern: '^†',
        description: 'REQUIRED. Path to store result (e.g., †state.results). Without this, result is NOT stored.',
      },
      ...inputProps,
      _output: {
        type: 'object',
        properties: outputProps,
        additionalProperties: true,
        description: 'Expected output structure for latent execution',
      },
    },
    // _outputPath is required per docs/acts/008_agent_output.md:155-157
    // Without it, explicit tools are fire-and-forget (result lost)
    required: ['_tool', '_outputPath'],
  };
}

/**
 * Get missing critical capabilities.
 *
 * @param assessment - Capability assessment result
 * @returns List of missing critical capabilities
 */
export function getMissingCritical(assessment: CapabilityAssessment): RequiredCapability[] {
  return assessment.required
    .filter((r) => r.priority === 'critical')
    .filter((r) => assessment.missing.includes(r.name));
}

/**
 * Get missing optional capabilities.
 *
 * @param assessment - Capability assessment result
 * @returns List of missing optional capabilities
 */
export function getMissingOptional(assessment: CapabilityAssessment): RequiredCapability[] {
  return assessment.required
    .filter((r) => r.priority === 'optional')
    .filter((r) => assessment.missing.includes(r.name));
}
