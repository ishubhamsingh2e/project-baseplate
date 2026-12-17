import type { FieldValues } from "react-hook-form";

export type ConditionOperator =
  | "equals"
  | "notEquals"
  | "in"
  | "notIn"
  | "contains"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "truthy"
  | "falsy"
  | "empty"
  | "notEmpty";

export interface FieldConditionRule {
  field: string;
  operator?: ConditionOperator;
  value?: unknown;
}

export interface CompoundAllCondition<
  TFieldValues extends FieldValues = FieldValues,
> {
  all: FormCondition<TFieldValues>[];
}

export interface CompoundAnyCondition<
  TFieldValues extends FieldValues = FieldValues,
> {
  any: FormCondition<TFieldValues>[];
}

export interface CompoundNotCondition<
  TFieldValues extends FieldValues = FieldValues,
> {
  not: FormCondition<TFieldValues>;
}

export type FormCondition<TFieldValues extends FieldValues = FieldValues> =
  | FieldConditionRule
  | CompoundAllCondition<TFieldValues>
  | CompoundAnyCondition<TFieldValues>
  | CompoundNotCondition<TFieldValues>
  | ((values: TFieldValues) => boolean);

export function getNestedValue(
  obj: Record<string, unknown> | undefined,
  path: string,
): unknown {
  if (!obj || !path) return undefined;
  if (path in obj) return obj[path];
  return path.split(".").reduce<unknown>((acc, key) => {
    if (
      acc &&
      typeof acc === "object" &&
      key in (acc as Record<string, unknown>)
    ) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function isEmptyValue(val: unknown): boolean {
  if (val === undefined || val === null || val === "") return true;
  if (Array.isArray(val)) return val.length === 0;
  return false;
}

function evaluateRule(
  rule: FieldConditionRule,
  values: Record<string, unknown>,
): boolean {
  const actual = getNestedValue(values, rule.field);
  const op: ConditionOperator = rule.operator ?? "equals";
  const expected = rule.value;

  switch (op) {
    case "equals":
      return actual === expected;
    case "notEquals":
      return actual !== expected;
    case "in":
      return Array.isArray(expected) && expected.includes(actual);
    case "notIn":
      return !Array.isArray(expected) || !expected.includes(actual);
    case "contains":
      if (Array.isArray(actual)) {
        return actual.includes(expected);
      }
      if (typeof actual === "string" && expected !== undefined) {
        return actual.toLowerCase().includes(String(expected).toLowerCase());
      }
      return false;
    case "gt":
      return typeof actual === "number" && typeof expected === "number"
        ? actual > expected
        : Number(actual) > Number(expected);
    case "gte":
      return typeof actual === "number" && typeof expected === "number"
        ? actual >= expected
        : Number(actual) >= Number(expected);
    case "lt":
      return typeof actual === "number" && typeof expected === "number"
        ? actual < expected
        : Number(actual) < Number(expected);
    case "lte":
      return typeof actual === "number" && typeof expected === "number"
        ? actual <= expected
        : Number(actual) <= Number(expected);
    case "truthy":
      return Boolean(actual);
    case "falsy":
      return !Boolean(actual);
    case "empty":
      return isEmptyValue(actual);
    case "notEmpty":
      return !isEmptyValue(actual);
    default:
      return true;
  }
}

export function evaluateCondition<
  TFieldValues extends FieldValues = FieldValues,
>(
  condition: FormCondition<TFieldValues> | undefined,
  values: TFieldValues,
): boolean {
  if (!condition) return true;

  if (typeof condition === "function") {
    try {
      return Boolean(condition(values));
    } catch {
      return false;
    }
  }

  if ("all" in condition && Array.isArray(condition.all)) {
    return condition.all.every((sub) => evaluateCondition(sub, values));
  }

  if ("any" in condition && Array.isArray(condition.any)) {
    return condition.any.some((sub) => evaluateCondition(sub, values));
  }

  if ("not" in condition && condition.not) {
    return !evaluateCondition(condition.not, values);
  }

  if ("field" in condition) {
    return evaluateRule(condition, values as Record<string, unknown>);
  }

  return true;
}
