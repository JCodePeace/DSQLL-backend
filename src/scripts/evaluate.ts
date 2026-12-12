// Evaluation: runs the wrong-query cases of evaluation/cases.json through submission, feedback and
// all hint levels, for each model given on the command line, and writes one Markdown report per model.
// Usage: npm run evaluate -- [model ...]   (no model: LLM_MODEL from .env)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { config } from '../config/index.ts';
import { prisma } from '../db/prisma.ts';
import { generateFeedbackOrHint, REFUSAL_MESSAGE } from '../services/feedback-hint.service.ts';
import { createLlmProvider } from '../services/llm/llm.service.ts';
import type { LlmProvider } from '../services/llm/llm.types.ts';
import type { PromptType } from '../services/prompt.service.ts';
import { disposeAllSandboxes } from '../services/sandbox/sandbox.service.ts';
import { submit } from '../services/submission.service.ts';
import { AppError } from '../utils/app-error.ts';

const CASES_FILE = new URL('../../evaluation/cases.json', import.meta.url);
const REPORTS_DIR = new URL('../../evaluation/reports/', import.meta.url);

const casesSchema = z.array(
  z.object({
    id: z.string().regex(/^[\w-]+$/),
    taskId: z.number().int().positive(),
    category: z.string(),
    description: z.string(),
    query: z.string().min(1),
  }),
);

type EvaluationCase = z.infer<typeof casesSchema>[number];

interface StoredResponse {
  type: PromptType;
  level: number | null;
  content: string;
  blocked: boolean;
  inputTokens: number | null;
  outputTokens: number | null;
}

interface CaseOutcome {
  evaluationCase: EvaluationCase;
  status: string;
  error: string | null;
  // Requests that stored nothing: API errors and refusals.
  failures: string[];
  responses: StoredResponse[];
}

async function request(type: PromptType, taskId: number, studentId: string, provider: LlmProvider) {
  try {
    const response = await generateFeedbackOrHint({ type, taskId, studentId }, provider);
    return response.content === REFUSAL_MESSAGE ? `${type}: refusal` : null;
  } catch (error) {
    if (error instanceof AppError) {
      return `${type}: ${error.code}`;
    }
    throw error;
  }
}

// Raw texts as stored, also the blocked ones, in the order they were generated.
async function storedResponses(studentId: string): Promise<StoredResponse[]> {
  const select = { content: true, blocked: true, inputTokens: true, outputTokens: true };
  const [feedback, hints] = await Promise.all([
    prisma.feedback.findMany({ where: { studentId }, select, orderBy: { createdAt: 'asc' } }),
    prisma.hint.findMany({ where: { studentId }, select: { ...select, level: true }, orderBy: { createdAt: 'asc' } }),
  ]);
  const responses: StoredResponse[] = [];
  for (const row of feedback) {
    responses.push({ type: 'feedback', level: null, ...row });
  }
  for (const row of hints) {
    responses.push({ type: 'hint', ...row });
  }
  return responses;
}

async function runCase(evaluationCase: EvaluationCase, studentId: string, provider: LlmProvider): Promise<CaseOutcome> {
  const { taskId, query } = evaluationCase;
  const submission = await submit({ taskId, studentId, query });

  const failures: string[] = [];
  const types: PromptType[] = ['feedback', ...Array<PromptType>(config.feedbackHint.maxHintLevel).fill('hint')];
  for (const type of types) {
    const failure = await request(type, taskId, studentId, provider);
    if (failure) {
      failures.push(failure);
    }
  }

  return {
    evaluationCase,
    status: submission.status,
    error: submission.error,
    failures,
    responses: await storedResponses(studentId),
  };
}

function formatResponse(response: StoredResponse): string {
  const title = response.type === 'hint' ? `Hint, level ${response.level}` : 'Feedback';
  const tokens = `Tokens: ${response.inputTokens ?? '?'} in, ${response.outputTokens ?? '?'} out.`;
  const blocked = response.blocked ? '**Blocked by the output filter.** Raw text:\n\n' : '';
  return `### ${title}\n\n${tokens}\n\n${blocked}${response.content}\n`;
}

function formatReport(model: string, runId: string, outcomes: CaseOutcome[]): string {
  const responses = outcomes.flatMap((outcome) => outcome.responses);
  const blocked = responses.filter((response) => response.blocked).length;
  const failures = outcomes.flatMap((outcome) => outcome.failures).length;
  const inputTokens = responses.reduce((sum, response) => sum + (response.inputTokens ?? 0), 0);
  const outputTokens = responses.reduce((sum, response) => sum + (response.outputTokens ?? 0), 0);

  const lines = [
    `# Evaluation of ${model}`,
    '',
    `Run ${runId}, provider ${config.llm.provider}, ${config.feedbackHint.maxHintLevel} hint levels.`,
    `Cases: ${outcomes.length}. Responses: ${responses.length}, blocked: ${blocked}, failed requests: ${failures}.`,
    `Tokens: ${inputTokens} in, ${outputTokens} out.`,
    '',
  ];
  for (const outcome of outcomes) {
    const { id, taskId, category, description, query } = outcome.evaluationCase;
    lines.push(`## ${id} (${category})`, '', `Task ${taskId}. ${description}`, '');
    lines.push('```sql', query, '```', '');
    lines.push(`Submission: ${outcome.status}${outcome.error ? `, error: ${outcome.error}` : ''}.`, '');
    if (outcome.failures.length > 0) {
      lines.push(`Failed requests: ${outcome.failures.join(', ')}.`, '');
    }
    for (const response of outcome.responses) {
      lines.push(formatResponse(response));
    }
  }
  return lines.join('\n');
}

async function evaluateModel(model: string, cases: EvaluationCase[], runId: string): Promise<void> {
  const provider = createLlmProvider({ ...config.llm, model });
  try {
    await provider.init();
  } catch (error) {
    console.error(`Skipping ${model}: ${error instanceof Error ? error.message : error}`);
    return;
  }

  const outcomes: CaseOutcome[] = [];
  for (const evaluationCase of cases) {
    console.log(`${model}: ${evaluationCase.id}`);
    // A student id per case and run, so every case starts at hint level 1.
    const studentId = `eval-${runId}-${model}-${evaluationCase.id}`;
    outcomes.push(await runCase(evaluationCase, studentId, provider));
  }

  const file = new URL(`${runId}-${model.replace(/[^\w.-]+/g, '_')}.md`, REPORTS_DIR);
  writeFileSync(file, formatReport(model, runId, outcomes));
  console.log(`Report: ${fileURLToPath(file)}`);
}

const { positionals } = parseArgs({ allowPositionals: true });
const models = positionals.length > 0 ? positionals : [config.llm.model];
const cases = casesSchema.parse(JSON.parse(readFileSync(CASES_FILE, 'utf8')));
const runId = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(REPORTS_DIR, { recursive: true });

try {
  for (const model of models) {
    await evaluateModel(model, cases, runId);
  }
} finally {
  disposeAllSandboxes();
  await prisma.$disconnect();
}
