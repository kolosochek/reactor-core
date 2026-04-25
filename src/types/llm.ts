// src/types/llm.ts
export interface LLMProvider {
  name: string;
  complete(req: LLMCompletionRequest): Promise<LLMCompletionResponse>;
}

export interface LLMCompletionRequest {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  signal?: AbortSignal;
}

export interface LLMCompletionResponse {
  content: string;
  model: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  finishReason?: 'stop' | 'length' | 'content_filter' | 'tool_calls' | 'error';
}
