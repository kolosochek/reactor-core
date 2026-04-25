/**
 * Intent Interpreter
 *
 * Interprets natural language queries into structured intents
 * based on domain context.
 *
 * Uses LLM to classify user intent and extract constraints.
 */

import type { Schema } from '@augceo/schemistry';
import type { DomainContext, ScenarioInput, InterpretedIntent, ConstraintDef } from '../../types/index.js';
import type { LLMProvider } from '../../types/index.js';

export interface UnknownIntent {
  kind: 'unknown';
  reason: string;
}

/**
 * Enriched context shape used for intent interpretation.
 * Inline definition to avoid coupling to storage implementation.
 */
export interface IntentEnrichedContext {
  stats: {
    totalProcessIdeas: number;
    successRate: number;
    dominantActions: string[];
  };
  patterns: {
    successfulSequences: Array<{ tools: string[] }>;
  };
  recommendations: {
    warnings: string[];
  };
}

/**
 * Convert ConstraintDef to JSON Schema property.
 * Handles type mapping and adds enum values / ranges where applicable.
 */
function constraintDefToSchemaProperty(def: ConstraintDef): Schema {
  const base: Schema = { description: def.description };

  switch (def.type) {
    case 'number':
      base.type = 'number';
      if (def.range?.min !== undefined) base.minimum = def.range.min;
      if (def.range?.max !== undefined) base.maximum = def.range.max;
      break;
    case 'enum':
      base.type = 'string';
      if (def.values) base.enum = def.values;
      break;
    case 'boolean':
      base.type = 'boolean';
      break;
    case 'string':
    default:
      base.type = 'string';
      break;
  }

  return base;
}

/**
 * Build constraints schema from domain context.
 * Creates a proper JSON Schema with explicit properties for Vertex AI compatibility.
 */
function buildConstraintsSchema(domainConstraints: Record<string, ConstraintDef>): Schema {
  const properties: Record<string, Schema> = {};

  for (const [name, def] of Object.entries(domainConstraints)) {
    properties[name] = constraintDefToSchemaProperty(def);
  }

  // Add common range constraint patterns (min/max pairs for numeric values)
  properties.minPrice = { type: 'number', description: 'Minimum price filter' };
  properties.maxPrice = { type: 'number', description: 'Maximum price filter' };
  properties.minArea = { type: 'number', description: 'Minimum area filter (m²)' };
  properties.maxArea = { type: 'number', description: 'Maximum area filter (m²)' };

  return {
    type: 'object',
    properties,
    additionalProperties: true, // Allow unknown constraints for flexibility
    description: 'Extracted parameters from query',
  };
}

/**
 * Build intent schema with domain-specific constraints.
 * Generates schema dynamically based on domain context for LLM compatibility.
 */
function buildIntentSchema(domain: DomainContext): Schema {
  return {
    type: 'object',
    properties: {
      domain: {
        type: 'string',
        description: 'Domain identifier',
      },
      action: {
        type: 'string',
        description: 'Primary action: search, collect, analyze, enrich, report, compare',
      },
      subject: {
        type: 'string',
        description: 'What entity the action targets (e.g., property, district, statistics)',
      },
      constraints: buildConstraintsSchema(domain.constraints),
      reasoning: {
        type: 'string',
        description: 'Explain how you interpreted the query',
      },
      confidence: {
        type: 'number',
        minimum: 0,
        maximum: 1,
        description: 'How confident are you in this interpretation (0-1)',
      },
      alternatives: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            action: { type: 'string', description: 'Alternative action type' },
            subject: { type: 'string', description: 'Alternative subject' },
            confidence: { type: 'number', description: 'Confidence 0-1' },
          },
          required: ['action', 'subject', 'confidence'],
        },
        description: 'Alternative interpretations if ambiguous',
      },
    },
    required: ['domain', 'action', 'subject', 'constraints', 'reasoning', 'confidence'],
  };
}

/**
 * Build constraint type description for prompt
 */
function formatConstraintTypes(constraints: DomainContext['constraints']): string {
  return Object.entries(constraints)
    .map(([key, def]) => {
      let typeDesc = `${key}: ${def.type}`;
      if (def.values) {
        typeDesc += ` (${def.values.join(', ')})`;
      }
      if (def.range) {
        const min = def.range.min !== undefined ? def.range.min : '';
        const max = def.range.max !== undefined ? def.range.max : '';
        typeDesc += ` [${min}..${max}]`;
      }
      if (def.description) {
        typeDesc += ` - ${def.description}`;
      }
      return `- ${typeDesc}`;
    })
    .join('\n');
}

/**
 * Format enriched context for intent interpretation prompt.
 */
function formatEnrichedContextForPrompt(ctx: IntentEnrichedContext): string {
  if (ctx.stats.totalProcessIdeas === 0) return '';

  const lines: string[] = ['## Historical Context (from similar Process Ideas)'];

  // Observed patterns
  lines.push('### Observed Patterns');
  if (ctx.stats.dominantActions.length > 0) {
    lines.push(`- Dominant actions for similar queries: ${ctx.stats.dominantActions.join(', ')}`);
  }
  lines.push(`- Historical success rate: ${(ctx.stats.successRate * 100).toFixed(0)}%`);

  // Successful sequences
  if (ctx.patterns.successfulSequences.length > 0) {
    const sequences = ctx.patterns.successfulSequences
      .slice(0, 3)
      .map((s) => s.tools.join(' -> '))
      .join('; ');
    lines.push(`- Common successful tool sequences: ${sequences}`);
  }

  // Warnings
  if (ctx.recommendations.warnings.length > 0) {
    lines.push('### Warnings');
    ctx.recommendations.warnings.forEach((w) => lines.push(`- ${w}`));
  }

  lines.push('');
  lines.push("Consider these patterns when interpreting the user's intent.");

  return lines.join('\n');
}

/**
 * Build the system prompt for intent interpretation.
 */
function buildPromptText(
  input: ScenarioInput,
  domain: DomainContext,
  enrichedContext?: IntentEnrichedContext
): string {
  return `You are an intent classifier for the "${domain.domain}" domain.

## Domain Description
${domain.description}

## Available Actions
${domain.actions.map((a) => `- ${a}`).join('\n')}

## Known Entities
${domain.entities.map((e) => `- ${e}`).join('\n')}

## Constraint Types
${formatConstraintTypes(domain.constraints)}

## User Query
"${input.query}"

${input.hints ? `## Additional Hints\n${JSON.stringify(input.hints, null, 2)}` : ''}

${enrichedContext ? formatEnrichedContextForPrompt(enrichedContext) : ''}

## Your Task
Analyze the query and extract:
1. The primary action the user wants to perform
2. The subject/entity they're targeting
3. All constraints mentioned (price, location, size, etc.)
4. Your confidence in this interpretation (0-1)

Respond with a JSON object matching this schema:
${JSON.stringify(buildIntentSchema(domain), null, 2)}

If the query is ambiguous, provide alternative interpretations with confidence scores.`;
}

/**
 * Interpret user query into structured intent.
 *
 * Uses LLM to analyze the natural language query against
 * the domain context and extract structured information.
 *
 * @param input - User's scenario input with query
 * @param domain - Domain context with vocabulary and constraints
 * @param provider - LLM provider
 * @param enrichedContext - Optional historical context for pattern matching
 * @returns Interpreted intent with action, subject, and constraints
 */
export async function interpretIntent(
  input: ScenarioInput,
  domain: DomainContext,
  provider: LLMProvider,
  enrichedContext?: IntentEnrichedContext
): Promise<InterpretedIntent | UnknownIntent> {
  const promptText = buildPromptText(input, domain, enrichedContext);

  const response = await provider.complete({
    messages: [{ role: 'user', content: promptText }],
    jsonMode: true,
  });

  let parsed: unknown;
  try {
    parsed = JSON.parse(response.content);
  } catch {
    return { kind: 'unknown', reason: 'LLM response was not valid JSON' };
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return { kind: 'unknown', reason: 'LLM response was not a JSON object' };
  }

  // Ensure result has required fields
  const intent = parsed as InterpretedIntent;
  if (!intent.domain) {
    intent.domain = domain.domain;
  }

  // Fallback: if LLM omitted action, return unknown rather than defaulting to domain-specific behaviour
  if (!intent.action) {
    // TODO(reactor-core-extraction): re-think default intent fallback
    return { kind: 'unknown', reason: 'no domain action mapping for input' };
  }

  return intent;
}
