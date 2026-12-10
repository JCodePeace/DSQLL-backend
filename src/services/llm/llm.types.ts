import type { Config } from '../../config/env.ts';

export type LlmConfig = Config['llm'];

export interface LlmRequest {
  system: string;
  input: string;
  maxTokens?: number;
}

export interface LlmResponse {
  text: string;
  finish: 'completed' | 'max_tokens' | 'refusal' | 'other';
  provider: string;
  model: string;
  // Output tokens include reasoning tokens.
  usage: { inputTokens: number; outputTokens: number };
}

export interface LlmProvider {
  readonly name: string;
  // Startup check of the model; throws with a readable message.
  init(): Promise<void>;
  generate(request: LlmRequest): Promise<LlmResponse>;
}
