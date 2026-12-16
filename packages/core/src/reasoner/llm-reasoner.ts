import type { LanguageTier, ProxyMessage, Result } from '@baqueano/protocol';

import type { Decision, Plan } from '../domain/types';
import type {
  DecisionRequest,
  LlmPort,
  LlmRequest,
  PlanRequest,
  ReasonerPort,
} from '../ports/types';
import { decisionPrompt, planPrompt, type Prompt } from './prompts';
import { decisionJsonSchema, planJsonSchema, toDecision, toPlan } from './wire';

export type LlmReasonerOptions = {
  planTier?: LanguageTier;
  decideTier?: LanguageTier;
};

const ATTEMPTS = 2;

/**
 * ReasonerPort backed by a language model. Builds the prompts, asks for structured output and
 * validates it; an invalid answer gets one retry with the validation error as feedback.
 * Transport errors (quota, network) propagate untouched: retrying them here would only hide them.
 */
export class LlmReasoner implements ReasonerPort {
  readonly #llm: LlmPort;
  readonly #planTier: LanguageTier;
  readonly #decideTier: LanguageTier;

  constructor(llm: LlmPort, options: LlmReasonerOptions = {}) {
    this.#llm = llm;
    this.#planTier = options.planTier ?? 'smart';
    this.#decideTier = options.decideTier ?? 'smart';
  }

  plan(request: PlanRequest): Promise<Plan> {
    return this.#ask('plan', this.#planTier, planPrompt(request), planJsonSchema, toPlan);
  }

  decide(request: DecisionRequest): Promise<Decision> {
    return this.#ask(
      'decision',
      this.#decideTier,
      decisionPrompt(request),
      decisionJsonSchema,
      toDecision,
    );
  }

  async #ask<T>(
    what: string,
    tier: LanguageTier,
    prompt: Prompt,
    schema: LlmRequest['schema'],
    parse: (raw: unknown) => Result<T, string>,
  ): Promise<T> {
    const messages: ProxyMessage[] = [{ role: 'user', content: prompt.user }];
    let lastError = '';
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      const raw = await this.#llm.generate({ tier, system: prompt.system, messages, schema });
      const result = parse(raw);
      if (result.ok) return result.value;
      lastError = result.error;
      messages.push(
        { role: 'assistant', content: JSON.stringify(raw) },
        {
          role: 'user',
          content: `That answer is invalid: ${lastError}. Answer again following the schema and the rules.`,
        },
      );
    }
    throw new Error(`Invalid ${what} after ${ATTEMPTS} attempts: ${lastError}`);
  }
}
