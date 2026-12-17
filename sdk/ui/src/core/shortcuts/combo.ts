import type {
  ShortcutConflict,
  ShortcutOverlapKind,
  ShortcutPlatform,
  ShortcutShadow,
  ShortcutValidationError,
  ShortcutValidationResult,
} from "./types";

export interface ParsedModifiers {
  mod: boolean;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

export interface ParsedStep {
  modifiers: ParsedModifiers;
  key: string;
  raw: string;
  /** Preserves whether the author explicitly wrote "?" rather than "shift+/" */
  isQuestionMark?: boolean;
}

export interface ParsedSequence {
  steps: ParsedStep[];
  canonical: string;
  raw: string;
}

export class ShortcutParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShortcutParseError";
  }
}

const MODIFIER_ALIASES: Record<string, keyof ParsedModifiers> = {
  mod: "mod",
  cmdorctrl: "mod",
  commandorcontrol: "mod",
  ctrl: "ctrl",
  control: "ctrl",
  alt: "alt",
  option: "alt",
  opt: "alt",
  shift: "shift",
  meta: "meta",
  cmd: "meta",
  command: "meta",
  super: "meta",
  win: "meta",
};

const KEY_ALIASES: Record<string, string> = {
  esc: "escape",
  escape: "escape",
  return: "enter",
  enter: "enter",
  spacebar: "space",
  space: "space",
  del: "delete",
  delete: "delete",
  bs: "backspace",
  backspace: "backspace",
  up: "arrowup",
  arrowup: "arrowup",
  down: "arrowdown",
  arrowdown: "arrowdown",
  left: "arrowleft",
  arrowleft: "arrowleft",
  right: "arrowright",
  arrowright: "arrowright",
  plus: "+",
  slash: "/",
  question: "?",
};

export function detectShortcutPlatform(): ShortcutPlatform {
  if (typeof navigator === "undefined") return "mac";
  const navPlatform = (navigator.platform || "").toLowerCase();
  const ua = (navigator.userAgent || "").toLowerCase();
  if (navPlatform.includes("mac") || ua.includes("mac os")) {
    return "mac";
  }
  return "other";
}

function normalizeStepKey(rawKey: string): string {
  if (rawKey === " ") return "space";
  const trimmed = rawKey.trim();
  if (!trimmed) {
    throw new ShortcutParseError("Shortcut combo contains an empty key token");
  }
  const lower = trimmed.toLowerCase();
  if (lower in KEY_ALIASES) {
    return KEY_ALIASES[lower];
  }
  return lower;
}

export function parseShortcutStep(rawStep: string): ParsedStep {
  const trimmed = rawStep.trim();
  if (!trimmed) {
    throw new ShortcutParseError("Shortcut step cannot be empty");
  }

  // Handle literal "+" when authored standalone (not likely, but valid key)
  const parts =
    trimmed === "+" ? ["+"] : trimmed.split("+").map((p) => p.trim());

  if (parts.some((p) => p === "")) {
    throw new ShortcutParseError(`Malformed shortcut step "${rawStep}"`);
  }

  const modifiers: ParsedModifiers = {
    mod: false,
    ctrl: false,
    alt: false,
    shift: false,
    meta: false,
  };

  const nonModifiers: string[] = [];
  for (const part of parts) {
    const lower = part.toLowerCase();
    const modKey = MODIFIER_ALIASES[lower];
    // Preserve trailing "?" or "+" when passed cleanly, check if token is modifier AND not final token
    if (modKey) {
      modifiers[modKey] = true;
    } else {
      nonModifiers.push(part);
    }
  }

  if (nonModifiers.length === 0) {
    throw new ShortcutParseError(
      `Shortcut step "${rawStep}" is missing a primary key`,
    );
  }
  if (nonModifiers.length > 1) {
    throw new ShortcutParseError(
      `Shortcut step "${rawStep}" contains multiple primary keys ("${nonModifiers.join(", ")}"); separate chords with spaces`,
    );
  }

  const normalizedKey = normalizeStepKey(nonModifiers[0]);
  const isQuestionMark = normalizedKey === "?";

  return {
    modifiers,
    key: isQuestionMark ? "?" : normalizedKey,
    raw: trimmed,
    isQuestionMark,
  };
}

export function formatCanonicalStep(step: ParsedStep): string {
  const tokens: string[] = [];
  if (step.modifiers.mod) tokens.push("mod");
  if (step.modifiers.ctrl) tokens.push("ctrl");
  if (step.modifiers.alt) tokens.push("alt");
  if (step.modifiers.shift) tokens.push("shift");
  if (step.modifiers.meta) tokens.push("meta");
  tokens.push(step.key);
  return tokens.join("+");
}

export function parseShortcutCombo(rawCombo: string): ParsedSequence {
  const trimmed = rawCombo.trim();
  if (!trimmed) {
    throw new ShortcutParseError("Shortcut combo cannot be empty");
  }

  const normalizedWhitespace = trimmed.replace(/\s*\+\s*/g, "+");
  const rawSteps = normalizedWhitespace.split(/\s+/).filter(Boolean);
  if (rawSteps.length === 0) {
    throw new ShortcutParseError("Shortcut combo cannot be empty");
  }
  if (rawSteps.length > 3) {
    throw new ShortcutParseError(
      `Shortcut sequence "${rawCombo}" exceeds maximum 3 chord steps`,
    );
  }

  const steps = rawSteps.map(parseShortcutStep);
  const canonical = steps.map(formatCanonicalStep).join(" ");

  return {
    steps,
    canonical,
    raw: trimmed,
  };
}

export function tryParseShortcutCombo(
  rawCombo: string,
): { ok: true; value: ParsedSequence } | { ok: false; error: string } {
  try {
    return { ok: true, value: parseShortcutCombo(rawCombo) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function matchesStep(
  event: KeyboardEvent,
  step: ParsedStep,
  platform: ShortcutPlatform = detectShortcutPlatform(),
): boolean {
  const expectedCtrl =
    step.modifiers.ctrl || (step.modifiers.mod && platform !== "mac");
  const expectedMeta =
    step.modifiers.meta || (step.modifiers.mod && platform === "mac");
  const expectedAlt = step.modifiers.alt;
  const expectedShift = step.modifiers.shift;

  if (Boolean(event.ctrlKey) !== expectedCtrl) return false;
  if (Boolean(event.metaKey) !== expectedMeta) return false;
  if (Boolean(event.altKey) !== expectedAlt) return false;

  const eventKey =
    event.key === " " ? "space" : (event.key || "").toLowerCase();

  // Special case: "?" typically produces event.key === "?" with event.shiftKey === true on QWERTY layouts
  if (step.isQuestionMark) {
    const matchesQuestion =
      event.key === "?" || (event.shiftKey && event.code === "Slash");
    return matchesQuestion;
  }

  if (Boolean(event.shiftKey) !== expectedShift) return false;

  if (eventKey === step.key) return true;

  // Support digit codes when Alt or Shift alters event.key on macOS (e.g. Option/Alt+letter or Digit1)
  if (/^[0-9]$/.test(step.key) && event.code === `Digit${step.key}`) {
    return true;
  }
  if (
    /^[a-z]$/.test(step.key) &&
    event.code === `Key${step.key.toUpperCase()}`
  ) {
    return true;
  }

  return false;
}

interface ConcreteStepShape {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  key: string;
}

/**
 * Expands a ParsedStep into all concrete modifier+key shapes it claims for overlap comparison.
 * - Under platform="any", `mod` claims both `meta` and `ctrl`.
 * - `?` and `shift+/` normalize to the same logical shape `{ shift: true, key: "/" }`.
 */
function expandStepShapes(
  step: ParsedStep,
  platform: ShortcutPlatform | "any",
): ConcreteStepShape[] {
  const baseKey = step.isQuestionMark ? "/" : step.key;
  const baseShift = step.isQuestionMark ? true : step.modifiers.shift;

  const base: ConcreteStepShape = {
    ctrl: step.modifiers.ctrl,
    alt: step.modifiers.alt,
    shift: baseShift,
    meta: step.modifiers.meta,
    key: baseKey,
  };

  if (!step.modifiers.mod) {
    return [base];
  }
  if (platform === "mac") {
    return [{ ...base, meta: true }];
  }
  if (platform === "other") {
    return [{ ...base, ctrl: true }];
  }
  return [
    { ...base, meta: true },
    { ...base, ctrl: true },
  ];
}

function stepsCollide(
  a: ParsedStep,
  b: ParsedStep,
  platform: ShortcutPlatform | "any",
): ShortcutOverlapKind | null {
  const exactSame = formatCanonicalStep(a) === formatCanonicalStep(b);
  if (exactSame) return "EXACT";

  const shapesA = expandStepShapes(a, platform);
  const shapesB = expandStepShapes(b, platform);

  for (const sa of shapesA) {
    for (const sb of shapesB) {
      if (
        sa.ctrl === sb.ctrl &&
        sa.alt === sb.alt &&
        sa.shift === sb.shift &&
        sa.meta === sb.meta &&
        sa.key === sb.key
      ) {
        return "MODIFIER_ALIAS";
      }
    }
  }
  return null;
}

/**
 * Checks whether two shortcut strings overlap on the given platform (or across any platform by default).
 * Detects exact collisions ("mod+k" vs "mod+k"), modifier aliases ("mod+k" vs "meta+k" / "?" vs "shift+/"),
 * and chord prefixes ("g" vs "g i").
 */
export function combosOverlap(
  comboA: string,
  comboB: string,
  platform: ShortcutPlatform | "any" = "any",
): ShortcutOverlapKind | null {
  const parsedA = tryParseShortcutCombo(comboA);
  const parsedB = tryParseShortcutCombo(comboB);
  if (!parsedA.ok || !parsedB.ok) return null;

  const stepsA = parsedA.value.steps;
  const stepsB = parsedB.value.steps;
  const minLen = Math.min(stepsA.length, stepsB.length);

  let hasAlias = false;
  for (let i = 0; i < minLen; i++) {
    const kind = stepsCollide(stepsA[i], stepsB[i], platform);
    if (!kind) return null;
    if (kind === "MODIFIER_ALIAS") {
      hasAlias = true;
    }
  }

  if (stepsA.length !== stepsB.length) {
    return "CHORD_PREFIX";
  }
  return hasAlias ? "MODIFIER_ALIAS" : "EXACT";
}

export interface ValidatableShortcutSpec {
  id: string;
  combo: string | readonly string[];
  label: string;
  scope?: string;
  enabled?: boolean;
  allowConflict?: boolean;
  source?: string;
}

export interface ValidateShortcutOptions {
  platform?: ShortcutPlatform | "any";
  scopePriorities?: ReadonlyMap<string, number>;
}

export function toComboList(combo: string | readonly string[]): string[] {
  return Array.isArray(combo) ? [...combo] : [combo as string];
}

/**
 * Pure static validator for shortcut definitions.
 * - Validates syntax of all combos
 * - Detects EXACT, MODIFIER_ALIAS, and CHORD_PREFIX overlaps within the same scope
 * - Computes cross-scope shadows based on active scope priorities
 */
export function validateShortcutDefinitions(
  definitions: readonly ValidatableShortcutSpec[],
  options: ValidateShortcutOptions = {},
): ShortcutValidationResult {
  const platform = options.platform ?? "any";
  const conflicts: ShortcutConflict[] = [];
  const shadows: ShortcutShadow[] = [];
  const errors: ShortcutValidationError[] = [];

  interface NormalizedEntry {
    id: string;
    label: string;
    scope: string;
    source?: string;
    enabled: boolean;
    allowConflict: boolean;
    rawCombo: string;
    canonicalCombo: string;
  }

  const parsedEntries: NormalizedEntry[] = [];

  for (const def of definitions) {
    const scope = def.scope || "global";
    const enabled = def.enabled !== false;
    const combos = toComboList(def.combo);

    for (const rawCombo of combos) {
      const parsed = tryParseShortcutCombo(rawCombo);
      if (!parsed.ok) {
        errors.push({ id: def.id, combo: rawCombo, error: parsed.error });
        continue;
      }
      parsedEntries.push({
        id: def.id,
        label: def.label,
        scope,
        source: def.source,
        enabled,
        allowConflict: Boolean(def.allowConflict),
        rawCombo,
        canonicalCombo: parsed.value.canonical,
      });
    }
  }

  const seenConflictKeys = new Set<string>();
  const seenShadowKeys = new Set<string>();

  for (let i = 0; i < parsedEntries.length; i++) {
    const a = parsedEntries[i];
    if (!a.enabled) continue;

    for (let j = i + 1; j < parsedEntries.length; j++) {
      const b = parsedEntries[j];
      if (!b.enabled) continue;

      const overlap = combosOverlap(a.rawCombo, b.rawCombo, platform);
      if (!overlap) continue;

      if (a.scope === b.scope) {
        // Intentional multi-alias on same shortcut is skipped unless an alias literally duplicates another alias on self
        if (a.id === b.id && overlap !== "EXACT") continue;
        if (a.allowConflict || b.allowConflict) continue;

        const dedupeKey = `${a.scope}|${a.id}|${b.id}|${a.canonicalCombo}|${b.canonicalCombo}`;
        if (seenConflictKeys.has(dedupeKey)) continue;
        seenConflictKeys.add(dedupeKey);

        conflicts.push({
          id: `${a.scope}:${a.id}<>${b.id}:${a.canonicalCombo}`,
          kind: overlap,
          scope: a.scope,
          combo:
            a.canonicalCombo === b.canonicalCombo
              ? a.canonicalCombo
              : `${a.canonicalCombo} ↔ ${b.canonicalCombo}`,
          existingId: a.id,
          existingLabel: a.label,
          existingSource: a.source,
          incomingId: b.id,
          incomingLabel: b.label,
          incomingSource: b.source,
          message: `${overlap} shortcut overlap in scope "${a.scope}": "${a.label}" (${a.canonicalCombo}) conflicts with "${b.label}" (${b.canonicalCombo})`,
        });
      } else {
        const prioA =
          options.scopePriorities?.get(a.scope) ??
          (a.scope === "global" ? 0 : 10);
        const prioB =
          options.scopePriorities?.get(b.scope) ??
          (b.scope === "global" ? 0 : 10);
        const [winner, loser, winPrio, losePrio] =
          prioA >= prioB ? [a, b, prioA, prioB] : [b, a, prioB, prioA];

        const shadowKey = `${winner.id}|${loser.id}|${winner.canonicalCombo}`;
        if (seenShadowKeys.has(shadowKey)) continue;
        seenShadowKeys.add(shadowKey);

        shadows.push({
          combo: winner.canonicalCombo,
          activeScope: winner.scope,
          activeId: winner.id,
          activeLabel: winner.label,
          activePriority: winPrio,
          shadowedScope: loser.scope,
          shadowedId: loser.id,
          shadowedLabel: loser.label,
          shadowedPriority: losePrio,
        });
      }
    }
  }

  return {
    valid: errors.length === 0 && conflicts.length === 0,
    conflicts,
    shadows,
    errors,
  };
}

const DISPLAY_TOKEN_MAC: Record<string, string> = {
  mod: "⌘",
  meta: "⌘",
  ctrl: "⌃",
  alt: "⌥",
  shift: "⇧",
  escape: "Esc",
  enter: "↵",
  backspace: "⌫",
  delete: "⌦",
  space: "Space",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
};

const DISPLAY_TOKEN_OTHER: Record<string, string> = {
  mod: "Ctrl",
  meta: "Meta",
  ctrl: "Ctrl",
  alt: "Alt",
  shift: "Shift",
  escape: "Esc",
  enter: "Enter",
  backspace: "Backspace",
  delete: "Del",
  space: "Space",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
};

/**
 * Formats a shortcut string into display keycap tokens for <KbdShortcut />.
 * Chord steps are separated by "then" token marker `"→"`.
 */
export function formatComboTokens(
  rawCombo: string,
  platform: ShortcutPlatform = detectShortcutPlatform(),
): string[] {
  const parsed = tryParseShortcutCombo(rawCombo);
  if (!parsed.ok) return [rawCombo];

  const map = platform === "mac" ? DISPLAY_TOKEN_MAC : DISPLAY_TOKEN_OTHER;
  const tokens: string[] = [];

  parsed.value.steps.forEach((step, idx) => {
    if (idx > 0) {
      tokens.push("→");
    }
    if (step.modifiers.ctrl) tokens.push(map.ctrl);
    if (step.modifiers.alt) tokens.push(map.alt);
    if (step.modifiers.shift) tokens.push(map.shift);
    if (step.modifiers.meta) tokens.push(map.meta);
    if (step.modifiers.mod) tokens.push(map.mod);
    tokens.push(map[step.key] ?? step.key.toUpperCase());
  });

  return tokens;
}
