// Venice-specific request parameters and the startup model check.
import type { Model } from 'openai/resources/models';
import type { LlmConfig } from '../llm.types.ts';

// Sent on every request. Without the Venice system prompt the published prompt is the whole prompt.
export const VENICE_PARAMETERS = {
  venice_parameters: {
    include_venice_system_prompt: false,
    enable_web_search: 'off',
    enable_web_scraping: false,
    enable_web_citations: false,
    strip_thinking_response: true,
  },
};

export const VENICE_BALANCE_HEADER = 'x-venice-balance-usd';

type VeniceModel = Model & {
  model_spec?: {
    privacy?: string;
    capabilities?: { supportsReasoningEffort?: boolean; reasoningEffortOptions?: string[] };
  };
};

// Throws if LLM_REASONING_EFFORT is not supported by the model; logs its privacy mode.
export function checkVeniceModel(model: Model, config: LlmConfig): void {
  const spec = (model as VeniceModel).model_spec;
  console.log(`LLM model ${config.model}, Venice privacy mode: ${spec?.privacy ?? 'unknown'}`);

  if (!config.reasoningEffort) {
    return;
  }
  const capabilities = spec?.capabilities;
  if (!capabilities?.supportsReasoningEffort) {
    throw new Error(`LLM_REASONING_EFFORT is set, but ${config.model} does not support reasoning effort`);
  }
  const options = capabilities.reasoningEffortOptions ?? [];
  if (!options.includes(config.reasoningEffort)) {
    throw new Error(
      `LLM_REASONING_EFFORT=${config.reasoningEffort} is not supported by ${config.model} (supported: ${options.join(', ')})`,
    );
  }
}
