// src/reactor/PlanGenerator.ts
// F1 factory: createPlanGenerator({ llm }) - LLM-driven plan generation.
// Source: ereal/reactor/src/reactor/PlanGenerator.ts
//
// Adjustments from source:
//   - LLM call routed via core LLMProvider.complete (jsonMode + JSON.parse +
//     manual shape narrowing) instead of @augceo/agent's AgentRequest +
//     @augceo/schemistry Schema.
//   - PlanSchema constant dropped: the expected JSON shape is described
//     inline in the prompt (mirrors PredictionGenerator).
//   - toolSchemas: Schema[] -> tools: Tool[]. We read tool.name and
//     tool.inputSchema.properties for the prompt; no @augceo/* coupling.
//   - ToolCall locally typed (Reactor.ts arrives in T21).
//   - Pure helpers (formatPathWarnings, formatConstraintWarnings,
//     validatePlanAcyclic) preserved verbatim.

import type {
  LLMProvider,
  HistoricalContext,
  InterpretedIntent,
  Tool,
} from '../types/index.js';
import type { CapabilityAssessment } from './CapabilityMapper.js';

// ToolCall mirrors the shape used inside the source's `./Reactor`.
// Will be re-exported (or imported) from Reactor.ts once T21 lands.
export interface ToolCall {
  _tool: string;
  _outputPath?: string;
  [key: string]: unknown;
}

export interface DataFlowConnection {
  from: { call: number; path: string };
  to: { call: number; path: string };
}

export interface GeneratedPlan {
  title: string;
  description: string;
  calls: ToolCall[];
  dataFlow: DataFlowConnection[];
  reasoning: string;
}

interface PathCorrectionEvidence {
  type: 'path_correction';
  tool: string;
  incorrectPath: string;
  correctPath: string;
}

export interface ConstraintFeasibilityForPrompt {
  supported: string[];
  derivable: Array<{ name: string; via: string }>;
  approximable: Array<{ name: string; fallback: Record<string, unknown> }>;
  unsupported: Array<{ name: string; alternative: string }>;
  warnings: string[];
}

// ──────────────────────────────────────────────────────────────────────────
// Pure prompt helpers (verbatim from source)
// ──────────────────────────────────────────────────────────────────────────

export function formatPathWarnings(
  lessons: Array<{
    type: string;
    classification: string;
    evidence: { failureContext?: string };
  }>,
): string {
  const pathLessons = lessons.filter((l) => {
    if (l.type !== 'anti_pattern' || l.classification !== 'avoid') return false;
    if (l.evidence?.failureContext === undefined) return false;

    try {
      const parsed = JSON.parse(l.evidence.failureContext) as { type?: string };
      return parsed.type === 'path_correction';
    } catch {
      return false;
    }
  });

  if (pathLessons.length === 0) return '';

  const lines: string[] = [];
  lines.push('## ⚠ Path Reference Warnings');
  lines.push('IMPORTANT: Avoid these incorrect path patterns when referencing state:');
  lines.push('');

  for (const lesson of pathLessons) {
    try {
      const evidence = JSON.parse(
        lesson.evidence.failureContext as string,
      ) as PathCorrectionEvidence;
      lines.push(
        `- ❌ \`${evidence.incorrectPath}\` → ✅ \`${evidence.correctPath}\` (tool: ${evidence.tool})`,
      );
    } catch {
      // Skip malformed evidence
    }
  }

  lines.push('');
  lines.push('When writing _outputPath and variable references, use the CORRECT paths above.');

  return lines.join('\n');
}

export function formatConstraintWarnings(feasibility: ConstraintFeasibilityForPrompt): string {
  if (feasibility.unsupported.length === 0 && feasibility.approximable.length === 0) {
    return '';
  }

  const lines: string[] = [];
  lines.push('## ⚠ Constraint Limitations');
  lines.push('The following user constraints CANNOT be applied as direct database filters:');
  lines.push('');

  if (feasibility.unsupported.length > 0) {
    lines.push('### Unsupported (no database column):');
    for (const u of feasibility.unsupported) {
      lines.push(`- **${u.name}**: ${u.alternative}`);
    }
    lines.push('');
  }

  if (feasibility.approximable.length > 0) {
    lines.push('### Approximated (using fallback filter):');
    for (const a of feasibility.approximable) {
      const fallbackStr = Object.entries(a.fallback)
        .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
        .join(', ');
      lines.push(`- **${a.name}**: Using ${fallbackStr || 'best approximation'}`);
    }
    lines.push('');
  }

  if (feasibility.derivable.length > 0) {
    lines.push('### Derivable (via text search):');
    for (const d of feasibility.derivable) {
      lines.push(`- **${d.name}**: ${d.via}`);
    }
    lines.push('');
  }

  lines.push('When generating the plan:');
  lines.push('1. Do NOT try to filter by unsupported constraints');
  lines.push('2. Include them in recovery suggestions for user');
  lines.push('3. Use approximable constraints as fallback filters');

  return lines.join('\n');
}

function formatToolSchema(tool: Tool): string {
  const inputProps = (
    tool.inputSchema as { properties?: Record<string, unknown> } | undefined
  )?.properties;
  if (!inputProps) {
    return `${tool.name}:\n${JSON.stringify(tool.inputSchema ?? {}, null, 2)}`;
  }
  return `${tool.name}:\n${JSON.stringify(inputProps, null, 2)}`;
}

function formatHistoricalStats(ctx: HistoricalContext): string {
  if (ctx.stats.totalRuns === 0) return '';

  const lines = ['## Historical Context'];
  lines.push(`- Similar runs: ${ctx.stats.totalRuns}`);
  lines.push(`- Success rate: ${(ctx.stats.successRate * 100).toFixed(0)}%`);
  lines.push(`- Avg iterations: ${ctx.stats.avgIterations.toFixed(1)}`);

  if (ctx.recommendations.tools.length > 0) {
    lines.push(`- Recommended tools: ${ctx.recommendations.tools.join(', ')}`);
  }
  if (ctx.recommendations.avoidPatterns.length > 0) {
    lines.push(`- Avoid patterns: ${ctx.recommendations.avoidPatterns.join(', ')}`);
  }
  const warnings = ctx.recommendations.warnings;
  if (warnings !== undefined && warnings.length > 0) {
    lines.push(`- Warnings: ${warnings.join('; ')}`);
  }

  return lines.join('\n');
}

function formatPrecedents(ctx: HistoricalContext): string | null {
  const successful = ctx.precedents.filter((p) => p.success);
  if (successful.length === 0) return null;

  const lines = ['## Successful Precedents', 'These similar tasks succeeded before:'];

  for (const p of successful.slice(0, 3)) {
    lines.push(`\n### ${p.intent.action} ${p.intent.subject}`);
    lines.push(`- Tools used: ${p.plan.calls.join(' → ')}`);
    lines.push(`- Iterations: ${p.iterations}`);
  }

  lines.push('\nConsider these patterns when creating your plan.');
  return lines.join('\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Acyclicity validator (verbatim from source)
// ──────────────────────────────────────────────────────────────────────────

export function validatePlanAcyclic(plan: GeneratedPlan): boolean {
  const numCalls = plan.calls.length;
  if (numCalls === 0) return true;

  const adjacency: Set<number>[] = Array.from({ length: numCalls }, () => new Set<number>());

  for (const flow of plan.dataFlow) {
    if (
      flow.from.call >= 0 &&
      flow.from.call < numCalls &&
      flow.to.call >= 0 &&
      flow.to.call < numCalls
    ) {
      const adj = adjacency[flow.from.call];
      if (adj !== undefined) adj.add(flow.to.call);
    }
  }

  const WHITE = 0;
  const GRAY = 1;
  const BLACK = 2;

  const color: number[] = Array<number>(numCalls).fill(WHITE);

  function hasCycle(node: number): boolean {
    color[node] = GRAY;
    const adj = adjacency[node];
    if (adj !== undefined) {
      for (const neighbor of adj) {
        if (color[neighbor] === GRAY) return true;
        if (color[neighbor] === WHITE && hasCycle(neighbor)) return true;
      }
    }
    color[node] = BLACK;
    return false;
  }

  for (let i = 0; i < numCalls; i++) {
    if (color[i] === WHITE) {
      if (hasCycle(i)) return false;
    }
  }

  return true;
}

// ──────────────────────────────────────────────────────────────────────────
// Factory
// ──────────────────────────────────────────────────────────────────────────

export interface PlanGeneratorDeps {
  llm: LLMProvider;
}

export interface GeneratePlanInputs {
  intent: InterpretedIntent;
  assessment: CapabilityAssessment;
  tools: Tool[];
  historicalContext?: HistoricalContext;
  lessonsPrompt?: string;
  constraintFeasibility?: ConstraintFeasibilityForPrompt;
  toolEffectivenessPrompt?: string;
}

interface RawPlan {
  title?: string;
  description?: string;
  calls?: ToolCall[];
  dataFlow?: DataFlowConnection[];
  reasoning?: string;
}

function buildPrompt(inputs: GeneratePlanInputs): string {
  const toolDescriptions = inputs.tools.map(formatToolSchema).join('\n\n');
  const historicalStats = inputs.historicalContext
    ? formatHistoricalStats(inputs.historicalContext)
    : '';

  return `You are a plan generator. Create an execution plan for the following intent.

## Intent
- Domain: ${inputs.intent.domain}
- Action: ${inputs.intent.action}
- Subject: ${inputs.intent.subject}
- Constraints: ${JSON.stringify(inputs.intent.constraints, null, 2)}
- Reasoning: ${inputs.intent.reasoning}

## Available Tools
${toolDescriptions}

## Tool Availability
- Explicit (fast, deterministic): ${inputs.assessment.explicit.join(', ') || 'none'}
- Latent (LLM-generated): ${inputs.assessment.latent.join(', ') || 'none'}
${historicalStats ? `\n${historicalStats}` : ''}
${inputs.lessonsPrompt ? `\n${inputs.lessonsPrompt}\n` : ''}${inputs.toolEffectivenessPrompt ? `\n${inputs.toolEffectivenessPrompt}\n` : ''}${inputs.constraintFeasibility ? `\n${formatConstraintWarnings(inputs.constraintFeasibility)}\n` : ''}
## Instructions
1. First, create a short title (3-8 words) that describes the plan's purpose
2. Write a brief description (1-2 sentences) explaining what the plan accomplishes
3. **CRITICAL: Generate a COMPLETE plan with ALL steps needed to reach the final result**
   - Do NOT generate just the "next step" - include the ENTIRE workflow
   - Include ALL tool calls from start to finish
   - The plan must be executable end-to-end without needing additional planning iterations
4. Use †state.* paths for data flow between calls (e.g., †state.step1, †state.parsed)
5. Each call should reference outputs from previous calls where needed using the same †state paths
6. Minimize the number of calls while ensuring correctness
7. Use †state.result for the final output

## Output Path Convention
- Use descriptive paths: †state.parsedIntent, †state.searchQuery, †state.results
- Each tool call should specify _outputPath to store its result
- Reference previous results using the same paths in subsequent calls

## Title and Description Guidelines
- Title should be action-oriented (e.g., "Search Items by Location", "Analyze Trends")
- Description should summarize the workflow briefly

## Output Shape
Return JSON with shape:
{
  "title": string,
  "description": string,
  "calls": [{ "_tool": string, "_outputPath": string, ...args }],
  "dataFlow": [{ "from": { "call": number, "path": string }, "to": { "call": number, "path": string } }],
  "reasoning": string
}

Generate the plan now.`;
}

function createDefaultPlan(): GeneratedPlan {
  return {
    title: 'Empty Plan',
    description: 'Plan generation failed',
    calls: [],
    dataFlow: [],
    reasoning: 'Failed to generate plan',
  };
}

export function createPlanGenerator(deps: PlanGeneratorDeps) {
  const { llm } = deps;

  return {
    async generatePlan(inputs: GeneratePlanInputs): Promise<GeneratedPlan> {
      const userPrompt = buildPrompt(inputs);

      if (inputs.lessonsPrompt !== undefined && inputs.lessonsPrompt.trim() !== '') {
        console.log('\n[PlanGenerator] Lessons prompt injected:');
        console.log('─'.repeat(50));
        console.log(inputs.lessonsPrompt);
        console.log('─'.repeat(50));
      } else {
        console.log('\n[PlanGenerator] No lessons prompt (empty or undefined)');
      }

      const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        { role: 'user', content: userPrompt },
      ];

      if (inputs.historicalContext !== undefined) {
        const precedentsText = formatPrecedents(inputs.historicalContext);
        if (precedentsText !== null) {
          messages.push({ role: 'user', content: precedentsText });
        }
      }

      let parsed: RawPlan | null = null;
      try {
        const response = await llm.complete({ messages, jsonMode: true });
        parsed = JSON.parse(response.content) as RawPlan;
      } catch (error) {
        console.error('[PlanGenerator] LLM call or JSON parse failed:', error);
      }

      if (parsed === null || typeof parsed.title !== 'string') {
        return createDefaultPlan();
      }

      return {
        title: parsed.title,
        description: parsed.description ?? '',
        calls: parsed.calls ?? [],
        dataFlow: parsed.dataFlow ?? [],
        reasoning: parsed.reasoning ?? '',
      };
    },
  };
}

export type PlanGenerator = ReturnType<typeof createPlanGenerator>;
