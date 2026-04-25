// src/reactor/ToolEffectivenessContext.ts
// F1 factory: createToolEffectivenessContext({ tools }) - returns ranked tools
// for plan generation context. Source: ereal/reactor/src/reactor/ToolEffectivenessContext.ts.

import type { ToolsRepository, ToolMetrics, RankedTool } from '../types/index.js';

interface GroupedTools {
  highValue: RankedTool[];
  stable: RankedTool[];
  degrading: RankedTool[];
  unreliable: RankedTool[];
}

export interface ToolEffectivenessDeps {
  tools: ToolsRepository;
}

// ──────────────────────────────────────────────────────────────────────────
// Pure helpers
// ──────────────────────────────────────────────────────────────────────────

function metricToRankedTool(m: ToolMetrics): RankedTool {
  return {
    ref: m.toolRef,
    capabilityName: m.capabilityName,
    classification: m.classification,
    successRate: m.successRate,
    totalExecutions: m.totalExecutions,
    avgDuration: m.avgDuration,
    crystallizationScore: m.crystallizationScore,
  };
}

function groupByClassification(tools: RankedTool[]): GroupedTools {
  return {
    highValue: tools.filter((t) => t.classification === 'high_value'),
    stable: tools.filter((t) => t.classification === 'stable'),
    degrading: tools.filter((t) => t.classification === 'degrading'),
    unreliable: tools.filter((t) => t.classification === 'unreliable'),
  };
}

function formatTool(tool: RankedTool): string {
  const successPct = (tool.successRate * 100).toFixed(0);
  const durationStr = tool.avgDuration > 0 ? `${tool.avgDuration.toFixed(0)}ms` : 'N/A';
  return `- ${tool.capabilityName}: ${successPct}% success, ${tool.totalExecutions} executions, avg ${durationStr}`;
}

export function formatToolEffectivenessForPrompt(rankedTools: RankedTool[]): string {
  if (rankedTools.length === 0) return '';

  const grouped = groupByClassification(rankedTools);
  const lines: string[] = ['## Tool Effectiveness Context', ''];

  if (grouped.highValue.length > 0) {
    lines.push('### High-Confidence Tools (proven effective):');
    for (const tool of grouped.highValue) lines.push(formatTool(tool));
    lines.push('');
  }
  if (grouped.stable.length > 0) {
    lines.push('### Stable Tools (reliable):');
    for (const tool of grouped.stable) lines.push(formatTool(tool));
    lines.push('');
  }
  if (grouped.degrading.length > 0) {
    lines.push('### Degrading Tools (declining effectiveness):');
    for (const tool of grouped.degrading) lines.push(`${formatTool(tool)} - avoid if possible`);
    lines.push('');
  }
  if (grouped.unreliable.length > 0) {
    lines.push('### Unreliable Tools (do not use):');
    for (const tool of grouped.unreliable) lines.push(`${formatTool(tool)} - AVOID`);
    lines.push('');
  }

  lines.push('When generating the plan:');
  lines.push('1. PREFER high-confidence tools where applicable');
  lines.push('2. CONSIDER stable tools as alternatives');
  lines.push('3. AVOID degrading tools unless necessary');
  lines.push('4. Use new/unproven tools only when no proven alternative exists');

  return lines.join('\n');
}

// ──────────────────────────────────────────────────────────────────────────
// Factory
// ──────────────────────────────────────────────────────────────────────────

export function createToolEffectivenessContext(deps: ToolEffectivenessDeps) {
  const { tools } = deps;

  return {
    /**
     * Phase 4.6: Load tool effectiveness data for a domain, returned as RankedTools
     * for downstream plan-prompt formatting.
     */
    async loadForPlanning(domain: string): Promise<RankedTool[]> {
      try {
        const metrics = await tools.list({ domain });
        return metrics.map(metricToRankedTool);
      } catch (error) {
        console.error('[ToolEffectivenessContext] FAILED to load effectiveness:', error);
        return [];
      }
    },

    formatForPrompt: formatToolEffectivenessForPrompt,
  };
}

export type ToolEffectivenessContext = ReturnType<typeof createToolEffectivenessContext>;
