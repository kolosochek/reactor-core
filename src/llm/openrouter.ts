// src/llm/openrouter.ts
// Reference LLMProvider impl backed by OpenRouter's chat-completions API.
// JSON mode is mapped to response_format: { type: 'json_object' }.

import type {
  LLMCompletionRequest,
  LLMCompletionResponse,
  LLMProvider,
} from '../types/index.js';

export interface OpenRouterConfig {
  apiKey: string;
  baseUrl?: string;
  defaultModel?: string;
}

interface OpenRouterChoice {
  message: { content: string };
  finish_reason?: string;
}

interface OpenRouterResponse {
  choices: OpenRouterChoice[];
  model: string;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

const DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1';
const DEFAULT_MODEL = 'anthropic/claude-sonnet-4-6';

export function createOpenRouter(config: OpenRouterConfig): LLMProvider {
  const baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;

  return {
    name: 'openrouter',
    async complete(req: LLMCompletionRequest): Promise<LLMCompletionResponse> {
      const body: Record<string, unknown> = {
        model: req.model ?? config.defaultModel ?? DEFAULT_MODEL,
        messages: req.messages,
      };
      if (req.temperature !== undefined) body.temperature = req.temperature;
      if (req.maxTokens !== undefined) body.max_tokens = req.maxTokens;
      if (req.jsonMode === true) body.response_format = { type: 'json_object' };

      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: req.signal,
      });

      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OpenRouter ${resp.status}: ${text}`);
      }

      const json = (await resp.json()) as OpenRouterResponse;
      const choice = json.choices[0];
      if (choice === undefined) {
        throw new Error('OpenRouter: empty choices');
      }

      const result: LLMCompletionResponse = {
        content: choice.message.content,
        model: json.model,
        finishReason: (choice.finish_reason ??
          'stop') as LLMCompletionResponse['finishReason'],
      };
      if (json.usage !== undefined) {
        result.usage = {
          promptTokens: json.usage.prompt_tokens,
          completionTokens: json.usage.completion_tokens,
          totalTokens: json.usage.total_tokens,
        };
      }
      return result;
    },
  };
}
