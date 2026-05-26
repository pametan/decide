/** A value an outcome can take. */
export type Outcome = string | number | boolean | Record<string, unknown>;

/** Comparison operators for the declarative (fixed-operator) condition form. */
export type Operator =
  | 'eq'
  | 'ne'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'in'
  | 'nin'
  | 'between'
  | 'matches'
  | 'exists';

/**
 * A condition tree. Leaves come in three forms — fixed operators, a named
 * custom predicate, or a safe expression string — and combine with all/any/not.
 */
export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  | { field: string; op: Operator; value?: unknown }
  | { predicate: string }
  | { expr: string };

/** How multiple matching decision-table rows are resolved. */
export type HitPolicy = 'first' | 'collect' | 'priority';

export interface TableRule {
  /** Stable id, surfaced in the trace / audit log. */
  id?: string;
  when: Condition;
  outcome: Outcome;
  /** Used by the `priority` hit policy (default 0). */
  priority?: number;
  /** Author-supplied human explanation, surfaced when the rule fires. */
  reason?: string;
}

export interface DecisionTable {
  kind: 'table';
  name: string;
  /** Defaults to `first`. */
  hitPolicy?: HitPolicy;
  /**
   * Under `collect`, when true and every matched outcome is a plain object,
   * the outcomes are shallow-merged (later rules win) into a single object.
   * Otherwise `collect` returns the list of matched outcomes.
   */
  collectMerge?: boolean;
  rules: TableRule[];
  /** Outcome when no rule matches. */
  fallback?: Outcome;
}

export interface Attribute {
  when: Condition;
  points: number;
  reason?: string;
}

export interface Characteristic {
  id: string;
  /** The first matching attribute contributes its points. */
  attributes: Attribute[];
}

export interface Band {
  min: number;
  max: number;
  outcome: Outcome;
  label?: string;
}

export interface Scorecard {
  kind: 'scorecard';
  name: string;
  /** Starting score (default 0). */
  base?: number;
  characteristics: Characteristic[];
  bands: Band[];
}

export type DecisionModel = DecisionTable | Scorecard;

/** A named custom predicate supplied at evaluation time. */
export type Predicate = (input: unknown) => boolean;

export interface EvaluateOptions {
  /** Named predicates referenced by `{ predicate: '...' }` conditions. */
  predicates?: Record<string, Predicate>;
  /** Which condition forms are permitted. All default to true. */
  allow?: { operators?: boolean; predicates?: boolean; expressions?: boolean };
}

export interface TraceEntry {
  ruleId?: string;
  fired: boolean;
  detail: string;
  /** Scorecard point contribution, when applicable. */
  points?: number;
  reason?: string;
}

export interface DecisionResult {
  /** A single outcome, a list (collect), or null when nothing matched. */
  outcome: Outcome | Outcome[] | null;
  matched: boolean;
  trace: TraceEntry[];
  /** Scorecard only. */
  score?: number;
  /** Scorecard only — the matched band's label. */
  band?: string;
}
