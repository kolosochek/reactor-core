/**
 * IdeaBuilder - Constructs complete Ideas before Reactor execution.
 *
 * Per docs/acts/303_ideator_reactor.md:
 * "Reactor is an Idea Transformer - takes Idea, produces Idea"
 *
 * This builder ensures Ideas are properly formed with:
 * - context as Message[] (per docs/acts/001_agent_request.md:48)
 * - schema containing tools via oneOf (per docs/acts/202_idea_vessel.md:24)
 * - proper Meta identity (per docs/acts/016_agent_meta.md)
 */

import type { JSONSchema7 } from 'json-schema';

// Tool schema in IdeaBuilder is a JSONSchema7 augmented with a logical name.
// We accept either a top-level `name`/`title` or the `_tool.const` convention.
type Schema = JSONSchema7 & { name?: string };

import {
  type Message,
  type IdeaMeta,
  type Plan,
  type MetaMessage,
  type InputMessage,
  type StateMessage,
  type PlanMessage,
  type DataMessage,
} from '../types/messages.js';

// Re-exports for backward compatibility
import type { Idea, IdeaSchema, IdeaSolution } from '../types/idea.js';
export type { Idea, IdeaSchema, IdeaSolution, IdeaMeta };

/**
 * Meta schema definition.
 */
const MetaSchema: JSONSchema7 = {
  type: 'object',
  properties: {
    domain: { type: 'string', description: 'Domain identifier' },
    path: { type: 'string', description: 'Path within domain' },
    version: { type: 'string', description: 'Hierarchical version' },
    branches: {
      type: 'array',
      items: { type: 'string' },
      description: 'Branch associations',
    },
    createdAt: { type: 'string', format: 'date-time', description: 'Creation timestamp' },
    parentRef: { type: 'string', description: 'Reference to parent version' },
  },
  required: ['domain', 'path', 'version', 'branches', 'createdAt'],
};

/**
 * IdeaBuilder - Fluent builder for constructing Ideas.
 *
 * Usage:
 * ```typescript
 * const idea = new IdeaBuilder()
 *   .withMeta({ domain: 'reactor.example', path: '/scenarios/123', ... })
 *   .withInput({ query: 'Find items...' })
 *   .withState({})
 *   .withTools(Tools.ParseSearchIntent, Tools.ExecuteSearch)
 *   .withOutputSchema(PropertySearchOutputSchema)
 *   .build();
 * ```
 */
export class IdeaBuilder {
  private messages: Message[] = [];
  private toolSchemas: Schema[] = [];
  private outputSchema?: JSONSchema7;
  private schemaVersion?: string;

  /**
   * Add Meta message to context.
   * Per docs/acts/016_agent_meta.md:26 - provides identity for LLM awareness.
   */
  withMeta(meta: IdeaMeta): this {
    // Remove any existing meta message
    this.messages = this.messages.filter((m) => m.type !== 'meta');

    const metaMessage: MetaMessage = {
      type: 'meta',
      role: 'system',
      meta,
    };
    // Meta should be first in context
    this.messages.unshift(metaMessage);
    return this;
  }

  /**
   * Add Input message to context.
   * Per docs/acts/006_agent_input.md - structured prompt for Request.
   */
  withInput(input: unknown, schema?: JSONSchema7): this {
    const inputMessage: InputMessage = {
      type: 'input',
      role: 'user',
      input,
      schema,
    };
    this.messages.push(inputMessage);
    return this;
  }

  /**
   * Add State message to context.
   * Per docs/acts/009_agent_state.md - persistent state between ticks.
   */
  withState(state: unknown, schema?: JSONSchema7): this {
    const stateMessage: StateMessage = {
      type: 'state',
      role: 'system',
      state,
      schema,
    };
    this.messages.push(stateMessage);
    return this;
  }

  /**
   * Add Plan message to context.
   * Per docs/acts/012_agent_plan.md - committed plan from previous tick.
   */
  withPlan(plan: Plan): this {
    const planMessage: PlanMessage = {
      type: 'plan',
      role: 'system',
      plan,
    };
    this.messages.push(planMessage);
    return this;
  }

  /**
   * Add Data message to context.
   * Per docs/acts/005_agent_data.md - arbitrary data with schema.
   */
  withData(data: unknown, schema?: JSONSchema7, kind?: string): this {
    const dataMessage: DataMessage = {
      type: 'data',
      role: 'system',
      data,
      schema,
      kind,
    };
    this.messages.push(dataMessage);
    return this;
  }

  /**
   * Add pre-executed Tool result to context.
   * Per docs/acts/008_agent_output.md:24-28 - includes provenance metadata.
   *
   * Use this when a Tool Call was executed BEFORE Reactor starts
   * (e.g., bootstrap schema fetch) and the result should be passed as context.
   *
   * @param result - The tool's output data
   * @param call - The original Tool Call that generated this result
   * @param date - ISO timestamp (defaults to now)
   */
  withToolResult(
    result: unknown,
    call: { _tool: string; [key: string]: unknown },
    date?: string
  ): this {
    const dataMessage: DataMessage = {
      type: 'data',
      role: 'system',
      data: result,
      _call: call,
      _date: date ?? new Date().toISOString(),
    };
    this.messages.push(dataMessage);
    return this;
  }

  /**
   * Define available Tools (The Palette).
   * These become part of schema.properties.calls.items.oneOf
   */
  withTools(...tools: Schema[]): this {
    this.toolSchemas = tools;
    return this;
  }

  /**
   * Define expected output schema.
   */
  withOutputSchema(schema: JSONSchema7): this {
    this.outputSchema = schema;
    return this;
  }

  /**
   * Set schema version for compatibility tracking.
   */
  withVersion(version: string): this {
    this.schemaVersion = version;
    return this;
  }

  /**
   * Build the complete Idea.
   * Returns {context, schema, solution: null}
   */
  build(): Idea {
    this.validate();

    return {
      context: [...this.messages],
      schema: this.buildSchema(),
      solution: null,
    };
  }

  /**
   * Validate builder state before build.
   */
  private validate(): void {
    // Must have Meta
    const hasMeta = this.messages.some((m) => m.type === 'meta');
    if (!hasMeta) {
      throw new Error('IdeaBuilder: Meta message is required. Use withMeta()');
    }

    // Must have at least one tool
    if (this.toolSchemas.length === 0) {
      throw new Error('IdeaBuilder: At least one tool is required. Use withTools()');
    }
  }

  /**
   * Build the schema with tools as oneOf.
   * Per docs/acts/202_idea_vessel.md:24
   */
  private buildSchema(): IdeaSchema {
    // Build $defs with Meta and all tools
    const $defs: Record<string, JSONSchema7> = {
      Meta: MetaSchema,
    };

    // Add tool schemas to $defs
    for (const tool of this.toolSchemas) {
      const toolName = this.getToolName(tool);
      $defs[toolName] = this.convertToolToJsonSchema(tool);
    }

    // Build oneOf references for tools
    const toolOneOf = this.toolSchemas.map((tool) => ({
      $ref: `#/$defs/${this.getToolName(tool)}`,
    }));

    const schema: IdeaSchema = {
      type: 'object',
      // NOTE: schemaVersion stored but not embedded - IdeaSchema is JSONSchema7 which has no version field
      properties: {
        meta: { $ref: '#/$defs/Meta' },
        ...(this.outputSchema !== undefined ? { output: this.outputSchema } : {}),
        calls: {
          type: 'array',
          items: {
            oneOf: toolOneOf,
          },
        },
      },
      $defs,
      required: ['meta', 'calls'],
    };

    return schema;
  }

  /**
   * Extract tool name from Schema.
   */
  private getToolName(tool: Schema): string {
    // Schema from @augceo/schemistry has name property
    if ('name' in tool && typeof tool.name === 'string') {
      return tool.name;
    }
    // Fallback to title
    if ('title' in tool && typeof tool.title === 'string') {
      return tool.title;
    }
    // Fallback: extract from _tool.const (standard Tool format per Tool.getName())
    if ('properties' in tool && tool.properties && '_tool' in tool.properties) {
      const toolProp = tool.properties._tool as { const?: string };
      if (toolProp?.const && typeof toolProp.const === 'string') {
        return toolProp.const;
      }
    }
    throw new Error('Tool schema must have a name or title property');
  }

  /**
   * Convert @augceo/schemistry Schema to JSONSchema7.
   */
  private convertToolToJsonSchema(tool: Schema): JSONSchema7 {
    const name = this.getToolName(tool);

    // Tools may carry their input shape in `properties` (canonical JSONSchema7)
    // or in a legacy `parameters` wrapper. Surface both.
    const legacyParameters = (tool as JSONSchema7 & { parameters?: JSONSchema7 }).parameters;
    const toolProperties =
      tool.properties ?? legacyParameters?.properties ?? {};

    const toolSchema: JSONSchema7 = {
      type: 'object',
      title: name,
      description: 'description' in tool ? String(tool.description) : undefined,
      properties: {
        _tool: {
          type: 'string',
          const: name,
          description: 'Tool identifier',
        },
        _outputPath: {
          type: 'string',
          description: 'REQUIRED. Output path for result storage (e.g., †state.result). Without this, result is LOST.',
        },
        ...toolProperties,
      },
      required: ['_tool', '_outputPath'],
    };

    return toolSchema;
  }

  /**
   * Extract Meta from built context.
   * Useful for getting identity after build.
   */
  getMeta(): IdeaMeta | undefined {
    const metaMsg = this.messages.find((m) => m.type === 'meta') as MetaMessage | undefined;
    return metaMsg?.meta;
  }

  /**
   * Create a new IdeaBuilder that forks from an existing Idea.
   * Sets parentRef and initial version bump.
   */
  static forkFrom(parent: Idea): IdeaBuilder {
    const builder = new IdeaBuilder();

    // Extract parent meta
    const parentMeta = parent.context.find((m) => m.type === 'meta') as MetaMessage | undefined;
    if (!parentMeta) {
      throw new Error('Cannot fork from Idea without Meta');
    }

    // Create forked meta with parentRef
    const forkedMeta: IdeaMeta = {
      ...parentMeta.meta,
      parentRef: `${parentMeta.meta.domain}${parentMeta.meta.path}@${parentMeta.meta.version}`,
      createdAt: new Date().toISOString(),
      // Version will be bumped by Reactor
    };

    builder.withMeta(forkedMeta);

    // Copy other context messages (except meta)
    for (const msg of parent.context) {
      if (msg.type !== 'meta') {
        builder.messages.push({ ...msg });
      }
    }

    return builder;
  }
}

/**
 * Helper to create a basic Meta object.
 */
export function createMeta(
  domain: string,
  path: string,
  options?: {
    version?: string;
    branches?: string[];
    parentRef?: string;
  }
): IdeaMeta {
  return {
    domain,
    path,
    version: options?.version ?? '1.0',
    branches: options?.branches ?? ['main'],
    createdAt: new Date().toISOString(),
    parentRef: options?.parentRef,
  };
}
