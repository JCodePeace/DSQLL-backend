// Picks the LLM provider from the config. app.ts awaits llm.init() before listen().
import { config } from '../../config/index.ts';
import type { LlmConfig, LlmProvider } from './llm.types.ts';
import { createChatCompletionsProvider } from './providers/chat-completions.provider.ts';
import { checkVeniceModel, VENICE_BALANCE_HEADER, VENICE_PARAMETERS } from './providers/venice.ts';

export type { LlmRequest, LlmResponse } from './llm.types.ts';

export function createLlmProvider(llmConfig: LlmConfig): LlmProvider {
  if (llmConfig.provider === 'venice') {
    return createChatCompletionsProvider(llmConfig, {
      extraBody: VENICE_PARAMETERS,
      checkModel: checkVeniceModel,
      balanceHeader: VENICE_BALANCE_HEADER,
    });
  }
  return createChatCompletionsProvider(llmConfig);
}

export const llm = createLlmProvider(config.llm);
