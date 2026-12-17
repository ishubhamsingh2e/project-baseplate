import type { FieldValues } from "react-hook-form";
import { getNestedValue } from "./conditions";

type Token =
  | { type: "number"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "%" }
  | { type: "paren"; value: "(" | ")" }
  | { type: "comma" };

function toNumeric(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  if (typeof raw === "boolean") return raw ? 1 : 0;
  if (typeof raw === "string") {
    const cleaned = raw.replace(/[$,%\s,]/g, "");
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function tokenizeExpression(
  expr: string,
  values: Record<string, unknown>,
): Token[] {
  // Resolve {field.path} placeholders into numeric literals first
  const resolved = expr.replace(/\{([^}]+)\}/g, (_match, fieldPath: string) => {
    const val = getNestedValue(values, fieldPath.trim());
    return String(toNumeric(val));
  });

  const tokens: Token[] = [];
  let i = 0;

  while (i < resolved.length) {
    const ch = resolved[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (i < resolved.length && /[0-9.]/.test(resolved[i])) {
        numStr += resolved[i++];
      }
      const num = Number(numStr);
      tokens.push({ type: "number", value: Number.isFinite(num) ? num : 0 });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let ident = "";
      while (i < resolved.length && /[a-zA-Z0-9_.]/.test(resolved[i])) {
        ident += resolved[i++];
      }
      tokens.push({ type: "ident", value: ident });
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "%") {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }

    if (ch === "(" || ch === ")") {
      tokens.push({ type: "paren", value: ch });
      i++;
      continue;
    }

    if (ch === ",") {
      tokens.push({ type: "comma" });
      i++;
      continue;
    }

    i++;
  }

  return tokens;
}

class FormulaParser {
  private pos = 0;

  constructor(
    private readonly tokens: Token[],
    private readonly values: Record<string, unknown>,
  ) {}

  parse(): number {
    if (this.tokens.length === 0) return 0;
    const result = this.parseExpression();
    return Number.isFinite(result) ? result : 0;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token | undefined {
    return this.tokens[this.pos++];
  }

  private parseExpression(): number {
    let left = this.parseTerm();
    while (true) {
      const next = this.peek();
      if (next?.type === "op" && (next.value === "+" || next.value === "-")) {
        this.consume();
        const right = this.parseTerm();
        left = next.value === "+" ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseTerm(): number {
    let left = this.parseUnary();
    while (true) {
      const next = this.peek();
      if (
        next?.type === "op" &&
        (next.value === "*" || next.value === "/" || next.value === "%")
      ) {
        this.consume();
        const right = this.parseUnary();
        if (next.value === "*") left = left * right;
        else if (next.value === "/") left = right === 0 ? 0 : left / right;
        else left = right === 0 ? 0 : left % right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): number {
    const next = this.peek();
    if (next?.type === "op" && next.value === "-") {
      this.consume();
      return -this.parseUnary();
    }
    if (next?.type === "op" && next.value === "+") {
      this.consume();
      return this.parseUnary();
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    const token = this.peek();
    if (!token) return 0;

    if (token.type === "number") {
      this.consume();
      return token.value;
    }

    if (token.type === "paren" && token.value === "(") {
      this.consume();
      const val = this.parseExpression();
      const closeToken = this.peek();
      if (closeToken?.type === "paren" && closeToken.value === ")") {
        this.consume();
      }
      return val;
    }

    if (token.type === "ident") {
      this.consume();
      const next = this.peek();
      if (next?.type === "paren" && next.value === "(") {
        this.consume();
        const args: number[] = [];
        const firstArg = this.peek();
        if (!(firstArg?.type === "paren" && firstArg.value === ")")) {
          args.push(this.parseExpression());
          while (this.peek()?.type === "comma") {
            this.consume();
            args.push(this.parseExpression());
          }
        }
        const closeToken = this.peek();
        if (closeToken?.type === "paren" && closeToken.value === ")") {
          this.consume();
        }
        return this.callFunction(token.value, args);
      }
      return toNumeric(getNestedValue(this.values, token.value));
    }

    this.consume();
    return 0;
  }

  private callFunction(name: string, args: number[]): number {
    switch (name.toLowerCase()) {
      case "round": {
        const val = args[0] ?? 0;
        const decimals = Math.max(0, Math.min(8, Math.trunc(args[1] ?? 0)));
        const factor = 10 ** decimals;
        return Math.round((val + Number.EPSILON) * factor) / factor;
      }
      case "floor":
        return Math.floor(args[0] ?? 0);
      case "ceil":
        return Math.ceil(args[0] ?? 0);
      case "abs":
        return Math.abs(args[0] ?? 0);
      case "min":
        return args.length ? Math.min(...args) : 0;
      case "max":
        return args.length ? Math.max(...args) : 0;
      case "sum":
        return args.reduce((acc, v) => acc + v, 0);
      default:
        return 0;
    }
  }
}

export function evaluateComputeFormula<
  TFieldValues extends FieldValues = FieldValues,
>(
  compute: string | ((values: TFieldValues) => string | number) | undefined,
  values: TFieldValues,
): string | number {
  if (!compute) return "";

  if (typeof compute === "function") {
    try {
      const result = compute(values);
      return result ?? "";
    } catch {
      return "";
    }
  }

  const record = values as Record<string, unknown>;

  if (compute.startsWith("template:")) {
    const template = compute.slice("template:".length);
    return template.replace(/\{([^}]+)\}/g, (_m, path: string) => {
      const val = getNestedValue(record, path.trim());
      return val === undefined || val === null ? "" : String(val);
    });
  }

  const tokens = tokenizeExpression(compute, record);
  const parser = new FormulaParser(tokens, record);
  return parser.parse();
}

export function formatComputedDisplay(
  value: string | number,
  options?: {
    format?: "currency" | "percentage" | "number" | "text";
    currencySymbol?: string;
    precision?: number;
  },
): string {
  if (
    typeof value === "string" &&
    options?.format !== "currency" &&
    options?.format !== "percentage" &&
    options?.format !== "number"
  ) {
    return value || "—";
  }

  const num = typeof value === "number" ? value : Number(value);
  const fmt = options?.format;
  const precision = options?.precision ?? 2;

  if (!Number.isFinite(num)) {
    return typeof value === "string" && value ? value : "—";
  }

  if (fmt === "currency") {
    const symbol = options?.currencySymbol || "$";
    const formatted = num.toLocaleString("en-US", {
      minimumFractionDigits: precision,
      maximumFractionDigits: precision,
    });
    return `${symbol}${formatted}`;
  }

  if (fmt === "percentage") {
    const formatted = num.toLocaleString("en-US", {
      minimumFractionDigits: options?.precision ?? 0,
      maximumFractionDigits: options?.precision ?? 2,
    });
    return `${formatted}%`;
  }

  if (fmt === "number") {
    return num.toLocaleString("en-US", {
      minimumFractionDigits: options?.precision ?? 0,
      maximumFractionDigits: options?.precision ?? 2,
    });
  }

  return String(value);
}
