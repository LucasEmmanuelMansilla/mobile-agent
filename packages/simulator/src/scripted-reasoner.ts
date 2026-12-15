import type {
  ConfirmationPort,
  Decision,
  DecisionRequest,
  Plan,
  PlanRequest,
  ReasonerPort,
} from '@baqueano/core';

export type ScriptedDecision = Decision | ((request: DecisionRequest) => Decision);

/** Deterministic reasoner for tests: replays scripted plans and decisions, records every request. */
export class ScriptedReasoner implements ReasonerPort {
  readonly planRequests: PlanRequest[] = [];
  readonly decisionRequests: DecisionRequest[] = [];
  private readonly plans: Plan[];
  private readonly decisions: ScriptedDecision[];

  constructor(script: { plans: Plan[]; decisions: ScriptedDecision[] }) {
    this.plans = [...script.plans];
    this.decisions = [...script.decisions];
  }

  async plan(request: PlanRequest): Promise<Plan> {
    this.planRequests.push(request);
    const plan = this.plans.shift();
    if (!plan) throw new Error(`ScriptedReasoner: no plan left for "${request.goal}"`);
    return plan;
  }

  async decide(request: DecisionRequest): Promise<Decision> {
    this.decisionRequests.push(request);
    const next = this.decisions.shift();
    if (!next) {
      throw new Error(
        `ScriptedReasoner: no decision left for sub-goal "${request.subGoal.description}"`,
      );
    }
    return typeof next === 'function' ? next(request) : next;
  }
}

/** Confirmation stand-in: scripted answers in order, then a default. Records what was asked. */
export class ScriptedConfirmation implements ConfirmationPort {
  readonly asked: { decision: Decision; reasons: string[] }[] = [];
  private readonly answers: boolean[];
  private readonly otherwise: boolean;

  constructor(script: { answers?: boolean[]; otherwise: boolean }) {
    this.answers = [...(script.answers ?? [])];
    this.otherwise = script.otherwise;
  }

  async confirm(decision: Decision, reasons: string[]): Promise<boolean> {
    this.asked.push({ decision, reasons });
    return this.answers.shift() ?? this.otherwise;
  }
}
