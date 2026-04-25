// src/llm/__tests__/openrouter.test.ts
// SCENARIO->INPUT->EXPECTED

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOpenRouter } from '../openrouter.js';

const originalFetch = globalThis.fetch;

describe('OpenRouter LLMProvider', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('builds the chat-completions request and parses success response', async () => {
    // SCENARIO: provider POSTs to /chat/completions and surfaces content/model/finishReason
    // INPUT
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'hello' }, finish_reason: 'stop' }],
            model: 'sonnet-4-6',
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
          }),
          { status: 200 },
        ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const llm = createOpenRouter({ apiKey: 'k', baseUrl: 'http://test' });
    const res = await llm.complete({
      messages: [{ role: 'user', content: 'hi' }],
      model: 'sonnet-4-6',
    });
    // EXPECTED
    expect(res.content).toBe('hello');
    expect(res.model).toBe('sonnet-4-6');
    expect(res.finishReason).toBe('stop');
    expect(res.usage?.promptTokens).toBe(10);
    expect(res.usage?.totalTokens).toBe(15);
    expect(fetchMock).toHaveBeenCalledOnce();
    const call = fetchMock.mock.calls[0];
    expect(call).toBeDefined();
    if (call === undefined) return;
    const [url, init] = call;
    expect(String(url)).toContain('/chat/completions');
    if (init === undefined) throw new Error('fetch was called without init');
    expect(init.method).toBe('POST');
    const body = JSON.parse(init.body as string) as { model: string; messages: unknown[] };
    expect(body.model).toBe('sonnet-4-6');
    expect(body.messages).toHaveLength(1);
  });

  it('falls back to defaultModel when request omits model', async () => {
    // SCENARIO: defaultModel from config is used when complete() does not pass model
    // INPUT
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        new Response(
          JSON.stringify({ choices: [{ message: { content: 'ok' } }], model: 'm' }),
          { status: 200 },
        ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const llm = createOpenRouter({ apiKey: 'k', defaultModel: 'haiku-4-5' });
    // EXPECTED
    await llm.complete({ messages: [{ role: 'user', content: 'x' }] });
    const call = fetchMock.mock.calls[0];
    if (call === undefined) throw new Error('fetch was not called');
    const init = call[1];
    if (init === undefined) throw new Error('fetch was called without init');
    const body = JSON.parse(init.body as string) as { model: string };
    expect(body.model).toBe('haiku-4-5');
  });

  it('emits response_format json_object when jsonMode=true', async () => {
    // SCENARIO: jsonMode flag is translated into OpenRouter's response_format
    // INPUT
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        new Response(
          JSON.stringify({ choices: [{ message: { content: '{}' } }], model: 'm' }),
          { status: 200 },
        ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const llm = createOpenRouter({ apiKey: 'k' });
    // EXPECTED
    await llm.complete({ messages: [{ role: 'user', content: 'x' }], jsonMode: true });
    const call = fetchMock.mock.calls[0];
    if (call === undefined) throw new Error('fetch was not called');
    const init = call[1];
    if (init === undefined) throw new Error('fetch was called without init');
    const body = JSON.parse(init.body as string) as { response_format?: { type: string } };
    expect(body.response_format?.type).toBe('json_object');
  });

  it('throws on non-2xx response with status code in message', async () => {
    // SCENARIO: HTTP error from OpenRouter
    // INPUT
    globalThis.fetch = (async () =>
      new Response('bad request', { status: 500 })) as unknown as typeof fetch;
    const llm = createOpenRouter({ apiKey: 'k' });
    // EXPECTED
    await expect(llm.complete({ messages: [{ role: 'user', content: 'x' }] })).rejects.toThrow(
      /500/,
    );
  });

  it('throws when response has empty choices array', async () => {
    // SCENARIO: malformed response with no choices
    // INPUT
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ choices: [], model: 'm' }), {
        status: 200,
      })) as unknown as typeof fetch;
    const llm = createOpenRouter({ apiKey: 'k' });
    // EXPECTED
    await expect(llm.complete({ messages: [{ role: 'user', content: 'x' }] })).rejects.toThrow(
      /empty choices/,
    );
  });

  it('sends Authorization header with Bearer apiKey', async () => {
    // SCENARIO: auth is forwarded as a Bearer header
    // INPUT
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        new Response(
          JSON.stringify({ choices: [{ message: { content: 'ok' } }], model: 'm' }),
          { status: 200 },
        ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const llm = createOpenRouter({ apiKey: 'sk-test-1234' });
    // EXPECTED
    await llm.complete({ messages: [{ role: 'user', content: 'x' }] });
    const call = fetchMock.mock.calls[0];
    if (call === undefined) throw new Error('fetch was not called');
    const init = call[1];
    if (init === undefined) throw new Error('fetch was called without init');
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer sk-test-1234');
  });
});
