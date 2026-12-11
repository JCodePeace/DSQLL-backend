// Prompts from prompts/*.md: "# System" becomes the system message, "# Input" the filled user message.
import { readFileSync } from 'node:fs';
import { config } from '../config/index.ts';

export type PromptType = 'feedback' | 'hint';

export interface Prompt {
  system: string;
  input: string;
}

export interface PromptValues {
  taskDescription: string;
  query: string;
  error: string;
  result: string;
  expectedResult: string;
  previousHints: string;
  hintLevel: string;
  maxHintLevel: string;
}

const PLACEHOLDERS: string[] = [
  'taskDescription',
  'query',
  'error',
  'result',
  'expectedResult',
  'previousHints',
  'hintLevel',
  'maxHintLevel',
] satisfies (keyof PromptValues)[];

const PLACEHOLDER = /\{\{(\w+)\}\}/g;
const SECTIONS = /^# System\s*\n([\s\S]*?)^# Input\s*\n([\s\S]*)$/m;

// Reads and checks one prompt file; throws on a missing section or an unknown placeholder.
function loadPrompt(type: PromptType): Prompt {
  const path = new URL(`../../prompts/${type}.md`, import.meta.url);
  const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  const sections = SECTIONS.exec(text);
  if (!sections) {
    throw new Error(`prompts/${type}.md needs a "# System" and a "# Input" section, in that order`);
  }
  for (const match of text.matchAll(PLACEHOLDER)) {
    if (!PLACEHOLDERS.includes(match[1])) {
      throw new Error(`prompts/${type}.md has an unknown placeholder {{${match[1]}}}`);
    }
  }
  return { system: sections[1].trim(), input: sections[2].trim() };
}

// Loaded on import, so a broken prompt stops the server at startup.
const startupPrompts: Record<PromptType, Prompt> = { feedback: loadPrompt('feedback'), hint: loadPrompt('hint') };

// Outside production the file is read again on each call, so edits apply without a restart.
export function getPrompt(type: PromptType): Prompt {
  return config.isProduction ? startupPrompts[type] : loadPrompt(type);
}

// Fills the placeholders in one pass, so text in a value is never treated as a placeholder.
export function fillPrompt(prompt: Prompt, values: PromptValues): Prompt {
  const fill = (template: string) =>
    template.replace(PLACEHOLDER, (_match, name: string) => values[name as keyof PromptValues]);
  return { system: fill(prompt.system), input: fill(prompt.input) };
}
