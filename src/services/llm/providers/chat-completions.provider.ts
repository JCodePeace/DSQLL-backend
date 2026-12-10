// LLM provider for any server with the OpenAI Chat Completions API (Venice, vLLM, Ollama, OpenAI).
import OpenAI, { APIError } from 'openai';
import type { Model } from 'openai/resources/models';
import type { ChatCompletion, ChatCompletionCreateParamsNonStreaming } from 'openai/resources/chat/completions';
import { AppError } from '../../../utils/app-error.ts';
import type { LlmConfig, LlmProvider, LlmRequest, LlmResponse } from '../llm.types.ts';

export interface ProviderOptions {
  extraBody?: Record<string, unknown>;
  checkModel?: (model: Model, config: LlmConfig) => void;
  balanceHeader?: string;
}

// Checks that the configured model is served, then runs the provider-specific check.
async function checkModel(client: OpenAI, config: LlmConfig, options: ProviderOptions): Promise<void> {
  const page = await client.models.list();
  const model = page.data.find((candidate) => candidate.id === config.model);
  if (!model) {
    throw new Error(`LLM_MODEL=${config.model} is not served by ${config.baseUrl}`);
  }
  options.checkModel?.(model, config);
}

function buildBody(
  config: LlmConfig,
  options: ProviderOptions,
  request: LlmRequest,
): ChatCompletionCreateParamsNonStreaming & Record<string, unknown> {
  const body: ChatCompletionCreateParamsNonStreaming & Record<string, unknown> = {
    model: config.model,
    messages: [
      { role: 'system', content: request.system },
      { role: 'user', content: request.input },
    ],
    max_completion_tokens: request.maxTokens ?? config.maxCompletionTokens,
    ...options.extraBody,
  };
  if (config.reasoningEffort) {
    body.reasoning_effort = config.reasoningEffort;
  }
  if (config.temperature !== undefined) {
    body.temperature = config.temperature;
  }
  return body;
}

function toLlmResponse(completion: ChatCompletion, provider: string): LlmResponse {
  const choice = completion.choices[0];
  const text = choice?.message.content ?? '';

  let finish: LlmResponse['finish'] = 'other';
  if (choice?.finish_reason === 'stop' && text.trim() !== '') {
    finish = 'completed';
  } else if (choice?.finish_reason === 'length') {
    finish = 'max_tokens';
  } else if (choice?.finish_reason === 'content_filter') {
    finish = 'refusal';
  }

  return {
    text,
    finish,
    provider,
    model: completion.model,
    usage: {
      inputTokens: completion.usage?.prompt_tokens ?? 0,
      outputTokens: completion.usage?.completion_tokens ?? 0,
    },
  };
}

// Maps an SDK error to the API error of this backend. The SDK has already retried 408/409/429/5xx.
function toAppError(error: unknown): unknown {
  if (!(error instanceof APIError)) {
    return error;
  }
  console.error(`LLM request failed (status ${error.status ?? 'none'}): ${error.message}`);

  if (error.status === 400 || error.status === 401 || error.status === 403 || error.status === 404) {
    return new AppError(500, 'LLM_MISCONFIGURED', 'The LLM service is misconfigured');
  }
  if (error.status === 402 || error.status === 429) {
    return new AppError(503, 'LLM_UNAVAILABLE', 'The LLM service is busy or out of credits');
  }
  return new AppError(502, 'LLM_UNAVAILABLE', 'The LLM service is not reachable');
}

async function generate(
  client: OpenAI,
  config: LlmConfig,
  options: ProviderOptions,
  request: LlmRequest,
): Promise<LlmResponse> {
  try {
    const body = buildBody(config, options, request);
    const { data, response } = await client.chat.completions.create(body).withResponse();
    if (options.balanceHeader) {
      console.log(`LLM balance: ${response.headers.get(options.balanceHeader) ?? 'unknown'}`);
    }
    return toLlmResponse(data, config.provider);
  } catch (error) {
    throw toAppError(error);
  }
}

export function createChatCompletionsProvider(config: LlmConfig, options: ProviderOptions = {}): LlmProvider {
  const client = new OpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseUrl,
    timeout: config.timeoutMs,
    maxRetries: config.maxRetries,
  });
  return {
    name: config.provider,
    init: () => checkModel(client, config, options),
    generate: (request) => generate(client, config, options, request),
  };
}
