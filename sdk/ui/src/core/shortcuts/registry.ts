import {
  detectShortcutPlatform,
  matchesStep,
  parseShortcutCombo,
  toComboList,
  validateShortcutDefinitions,
  type ParsedSequence,
} from "./combo";
import type {
  ActiveScopeInfo,
  RegisteredShortcutInfo,
  ShortcutConflict,
  ShortcutConflictPolicy,
  ShortcutDefinition,
  ShortcutFormTag,
  ShortcutInspectorSnapshot,
  ShortcutPlatform,
  ShortcutScopeOptions,
  ShortcutShadow,
} from "./types";

interface InternalRegistration {
  registrationId: number;
  def: ShortcutDefinition;
  combos: string[];
  parsedSequences: ParsedSequence[];
  scope: string;
  category: string;
  enabled: boolean;
  allowConflict: boolean;
  bypassExclusive: boolean;
  enableOnFormTags: boolean | readonly ShortcutFormTag[];
}

interface InternalScopeState {
  name: string;
  priority: number;
  exclusive: boolean;
  description?: string;
  refCount: number;
  order: number;
}

const DEFAULT_CHORD_TIMEOUT_MS = 1000;
const FORM_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

interface TargetElementLike {
  tagName?: string;
  isContentEditable?: boolean;
}

function asElementLike(obj: unknown): TargetElementLike | null {
  if (!obj || typeof obj !== "object") return null;
  const candidate = obj as TargetElementLike;
  if (
    typeof candidate.tagName === "string" ||
    typeof candidate.isContentEditable === "boolean"
  ) {
    return candidate;
  }
  return null;
}

function isEditableTarget(
  target: EventTarget | null,
  enableOnFormTags: boolean | readonly ShortcutFormTag[],
): boolean {
  if (enableOnFormTags === true) return false;

  const el =
    asElementLike(target) ??
    (typeof document !== "undefined"
      ? asElementLike(document.activeElement)
      : null);

  if (!el) return false;

  const tag = (el.tagName || "").toUpperCase();
  const isContentEditable = Boolean(el.isContentEditable);

  if (Array.isArray(enableOnFormTags)) {
    if (isContentEditable) {
      return !enableOnFormTags.includes("CONTENTEDITABLE");
    }
    if (FORM_TAGS.has(tag)) {
      return !enableOnFormTags.includes(tag as ShortcutFormTag);
    }
    return false;
  }

  return isContentEditable || FORM_TAGS.has(tag);
}

export interface ShortcutRegistryOptions {
  platform?: ShortcutPlatform;
  conflictPolicy?: ShortcutConflictPolicy;
  chordTimeoutMs?: number;
}

export class ShortcutRegistry {
  private platform: ShortcutPlatform;
  private conflictPolicy: ShortcutConflictPolicy;
  private chordTimeoutMs: number;

  private nextRegId = 1;
  private nextScopeOrder = 1;
  private registrations = new Map<number, InternalRegistration>();
  private scopes = new Map<string, InternalScopeState>();
  private listeners = new Set<() => void>();

  private conflicts: ShortcutConflict[] = [];
  private shadows: ShortcutShadow[] = [];
  private warnedConflictIds = new Set<string>();
  private cachedSnapshot: ShortcutInspectorSnapshot | null = null;

  private listenerAttached = false;
  private pendingChord: {
    stepsPressed: number;
    prefixCanonical: string;
    scope: string;
    expiresAt: number;
    timerId?: ReturnType<typeof setTimeout>;
  } | null = null;

  constructor(options: ShortcutRegistryOptions = {}) {
    this.platform = options.platform ?? detectShortcutPlatform();
    this.conflictPolicy = options.conflictPolicy ?? "warn";
    this.chordTimeoutMs = options.chordTimeoutMs ?? DEFAULT_CHORD_TIMEOUT_MS;
    // "global" baseline scope is always registered at priority 0
    this.scopes.set("global", {
      name: "global",
      priority: 0,
      exclusive: false,
      description: "Application-wide shell shortcuts",
      refCount: 1,
      order: 0,
    });
  }

  public setConflictPolicy(policy: ShortcutConflictPolicy): void {
    this.conflictPolicy = policy;
  }

  public getConflictPolicy(): ShortcutConflictPolicy {
    return this.conflictPolicy;
  }

  public setPlatform(platform: ShortcutPlatform): void {
    if (this.platform === platform) return;
    this.platform = platform;
    this.revalidateAndNotify();
  }

  public getPlatform(): ShortcutPlatform {
    return this.platform;
  }

  public activateScope(options: ShortcutScopeOptions): () => void {
    const name = options.name.trim() || "global";
    const priority = options.priority ?? (name === "global" ? 0 : 20);
    const exclusive = Boolean(options.exclusive);

    const existing = this.scopes.get(name);
    if (existing) {
      existing.refCount += 1;
      existing.priority = priority;
      existing.exclusive = exclusive;
      if (options.description) existing.description = options.description;
      existing.order = this.nextScopeOrder++;
    } else {
      this.scopes.set(name, {
        name,
        priority,
        exclusive,
        description: options.description,
        refCount: 1,
        order: this.nextScopeOrder++,
      });
    }

    this.revalidateAndNotify();

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const current = this.scopes.get(name);
      if (!current) return;
      current.refCount -= 1;
      if (current.refCount <= 0 && name !== "global") {
        this.scopes.delete(name);
      }
      this.revalidateAndNotify();
    };
  }

  public register(def: ShortcutDefinition): {
    registrationId: number;
    conflicts: ShortcutConflict[];
    unregister: () => void;
    update: (nextDef: ShortcutDefinition) => void;
  } {
    const registrationId = this.nextRegId++;
    const entry = this.buildInternalRegistration(registrationId, def);

    if (this.conflictPolicy === "replace") {
      // Remove any existing registrations in same scope overlapping incoming
      for (const [existingId, existing] of this.registrations.entries()) {
        if (existing.def.id === def.id && existing.scope === entry.scope) {
          this.registrations.delete(existingId);
        }
      }
    }

    this.registrations.set(registrationId, entry);
    this.ensureWindowListener();
    this.revalidateAndNotify();

    const relevantConflicts = this.conflicts.filter(
      (c) => c.incomingId === def.id || c.existingId === def.id,
    );

    if (this.conflictPolicy === "throw" && relevantConflicts.length > 0) {
      this.registrations.delete(registrationId);
      this.revalidateAndNotify();
      throw new Error(relevantConflicts[0].message);
    }

    return {
      registrationId,
      conflicts: relevantConflicts,
      update: (nextDef: ShortcutDefinition) => {
        if (!this.registrations.has(registrationId)) return;
        const nextEntry = this.buildInternalRegistration(
          registrationId,
          nextDef,
        );
        this.registrations.set(registrationId, nextEntry);
        this.revalidateAndNotify();
      },
      unregister: () => {
        if (this.registrations.delete(registrationId)) {
          this.revalidateAndNotify();
          if (this.registrations.size === 0) {
            this.detachWindowListener();
          }
        }
      },
    };
  }

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): ShortcutInspectorSnapshot => {
    if (this.cachedSnapshot) return this.cachedSnapshot;

    const shadowLookup = new Map<string, ShortcutShadow>();
    for (const sh of this.shadows) {
      shadowLookup.set(`${sh.shadowedScope}::${sh.shadowedId}`, sh);
    }

    const activeScopes = this.getEffectiveScopes();
    const shortcuts: RegisteredShortcutInfo[] = Array.from(
      this.registrations.values(),
    ).map((reg) => {
      const sh = shadowLookup.get(`${reg.scope}::${reg.def.id}`);
      return {
        registrationId: reg.registrationId,
        id: reg.def.id,
        combos: reg.combos,
        canonicalCombos: reg.parsedSequences.map((p) => p.canonical),
        label: reg.def.label,
        description: reg.def.description,
        category: reg.category,
        scope: reg.scope,
        enabled: reg.enabled,
        enableOnFormTags: reg.enableOnFormTags,
        allowConflict: reg.allowConflict,
        bypassExclusive: reg.bypassExclusive,
        source: reg.def.source,
        shadowedBy: sh
          ? {
              scope: sh.activeScope,
              id: sh.activeId,
              label: sh.activeLabel,
              priority: sh.activePriority,
            }
          : undefined,
      };
    });

    this.cachedSnapshot = {
      platform: this.platform,
      shortcuts,
      activeScopes,
      conflicts: this.conflicts,
      shadows: this.shadows,
      pendingChord: this.pendingChord
        ? {
            prefix: this.pendingChord.prefixCanonical,
            scope: this.pendingChord.scope,
            expiresAt: this.pendingChord.expiresAt,
          }
        : null,
    };

    return this.cachedSnapshot;
  };

  /** Direct keydown entrypoint — used by both window listener and unit tests */
  public handleKeyDown = (event: KeyboardEvent): boolean => {
    if (event.isComposing || event.keyCode === 229) return false;

    const now = Date.now();
    if (this.pendingChord && now > this.pendingChord.expiresAt) {
      this.clearPendingChord();
    }

    const activeScopes = this.getEffectiveScopes();
    const exclusiveFloor = this.getExclusiveFloor(activeScopes);

    // Group active scopes sorted highest priority first, then most recently activated
    const orderedScopeNames = activeScopes.map((s) => s.name);
    const scopePriorityMap = new Map(
      activeScopes.map((s) => [s.name, s.priority]),
    );

    // Build candidate registrations filtered by enabled, scope activity, exclusive floor, form guard, and `when`
    const candidates: InternalRegistration[] = [];
    for (const scopeName of orderedScopeNames) {
      const scopePriority = scopePriorityMap.get(scopeName) ?? 0;
      for (const reg of this.registrations.values()) {
        if (reg.scope !== scopeName) continue;
        if (!reg.enabled) continue;
        if (scopePriority < exclusiveFloor && !reg.bypassExclusive) continue;
        if (!reg.def.allowRepeat && event.repeat) continue;
        if (isEditableTarget(event.target, reg.enableOnFormTags)) continue;
        if (reg.def.when && !reg.def.when()) continue;
        candidates.push(reg);
      }
    }

    // 1. If a multi-step chord is currently in progress, check completing step first
    if (this.pendingChord) {
      const stepIdx = this.pendingChord.stepsPressed;
      const pendingPrefix = this.pendingChord.prefixCanonical;

      for (const reg of candidates) {
        for (const seq of reg.parsedSequences) {
          if (seq.steps.length <= stepIdx) continue;
          const seqPrefix = seq.steps
            .slice(0, stepIdx)
            .map((s) => s.raw.toLowerCase())
            .join(" ");
          const seqCanonicalPrefix = seq.canonical
            .split(" ")
            .slice(0, stepIdx)
            .join(" ");

          if (
            seqCanonicalPrefix !== pendingPrefix &&
            seqPrefix !== pendingPrefix
          ) {
            continue;
          }
          if (matchesStep(event, seq.steps[stepIdx], this.platform)) {
            if (seq.steps.length === stepIdx + 1) {
              this.clearPendingChord();
              return this.executeMatch(event, reg, seq.canonical);
            }
            // Advance deeper multi-step chord (up to 3 steps)
            this.setPendingChord(
              stepIdx + 1,
              seq.canonical
                .split(" ")
                .slice(0, stepIdx + 1)
                .join(" "),
              reg.scope,
            );
            if (reg.def.preventDefault !== false) event.preventDefault();
            if (reg.def.stopPropagation !== false) event.stopPropagation();
            return true;
          }
        }
      }

      // Pressed an unrelated key -> clear chord and fall through to check top-level single strokes
      this.clearPendingChord();
    }

    // 2. Match step 0: prefer exact 1-step match in highest-priority active scope;
    // if only chord prefix matches exist, initiate pending chord.
    let chordInitiator: { reg: InternalRegistration; prefix: string } | null =
      null;

    for (const reg of candidates) {
      for (const seq of reg.parsedSequences) {
        if (matchesStep(event, seq.steps[0], this.platform)) {
          if (seq.steps.length === 1) {
            return this.executeMatch(event, reg, seq.canonical);
          }
          if (!chordInitiator) {
            chordInitiator = {
              reg,
              prefix: seq.canonical.split(" ")[0],
            };
          }
        }
      }
    }

    if (chordInitiator) {
      this.setPendingChord(1, chordInitiator.prefix, chordInitiator.reg.scope);
      if (chordInitiator.reg.def.preventDefault !== false)
        event.preventDefault();
      if (chordInitiator.reg.def.stopPropagation !== false)
        event.stopPropagation();
      return true;
    }

    return false;
  };

  public reset(): void {
    this.clearPendingChord();
    this.registrations.clear();
    this.scopes.clear();
    this.scopes.set("global", {
      name: "global",
      priority: 0,
      exclusive: false,
      description: "Application-wide shell shortcuts",
      refCount: 1,
      order: 0,
    });
    this.conflicts = [];
    this.shadows = [];
    this.warnedConflictIds.clear();
    this.cachedSnapshot = null;
    this.detachWindowListener();
    this.notify();
  }

  private buildInternalRegistration(
    registrationId: number,
    def: ShortcutDefinition,
  ): InternalRegistration {
    const combos = toComboList(def.combo);
    const parsedSequences = combos.map((c) => parseShortcutCombo(c));
    return {
      registrationId,
      def,
      combos,
      parsedSequences,
      scope: def.scope?.trim() || "global",
      category: def.category?.trim() || "General",
      enabled: def.enabled !== false,
      allowConflict: Boolean(def.allowConflict),
      bypassExclusive: Boolean(def.bypassExclusive),
      enableOnFormTags: def.enableOnFormTags ?? false,
    };
  }

  private executeMatch(
    event: KeyboardEvent,
    reg: InternalRegistration,
    matchedCombo: string,
  ): boolean {
    if (reg.def.preventDefault !== false) {
      event.preventDefault();
    }
    if (reg.def.stopPropagation !== false) {
      event.stopPropagation();
    }
    reg.def.handler(event, matchedCombo);
    return true;
  }

  private setPendingChord(
    stepsPressed: number,
    prefixCanonical: string,
    scope: string,
  ): void {
    if (this.pendingChord?.timerId) {
      clearTimeout(this.pendingChord.timerId);
    }
    const timerId = setTimeout(() => {
      this.clearPendingChord();
    }, this.chordTimeoutMs);

    this.pendingChord = {
      stepsPressed,
      prefixCanonical,
      scope,
      expiresAt: Date.now() + this.chordTimeoutMs,
      timerId,
    };
    this.cachedSnapshot = null;
    this.notify();
  }

  private clearPendingChord(): void {
    if (!this.pendingChord) return;
    if (this.pendingChord.timerId) {
      clearTimeout(this.pendingChord.timerId);
    }
    this.pendingChord = null;
    this.cachedSnapshot = null;
    this.notify();
  }

  private getEffectiveScopes(): ActiveScopeInfo[] {
    const list: ActiveScopeInfo[] = [];

    // Always include active scopes; also include any scope implicitly referenced by an enabled shortcut?
    // No — explicit scope activation is the strict contract for scoped handling!
    for (const sc of this.scopes.values()) {
      list.push({
        name: sc.name,
        priority: sc.priority,
        exclusive: sc.exclusive,
        description: sc.description,
        refCount: sc.refCount,
        order: sc.order,
      });
    }

    list.sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      return b.order - a.order;
    });

    return list;
  }

  private getExclusiveFloor(activeScopes: ActiveScopeInfo[]): number {
    for (const sc of activeScopes) {
      if (sc.exclusive) {
        return sc.priority;
      }
    }
    return -Infinity;
  }

  private revalidateAndNotify(): void {
    const scopePriorities = new Map<string, number>();
    for (const sc of this.scopes.values()) {
      scopePriorities.set(sc.name, sc.priority);
    }

    const activeRegs = Array.from(this.registrations.values()).map((reg) => ({
      id: reg.def.id,
      combo: reg.combos,
      label: reg.def.label,
      scope: reg.scope,
      enabled: reg.enabled,
      allowConflict: reg.allowConflict,
      source: reg.def.source,
    }));

    const validation = validateShortcutDefinitions(activeRegs, {
      platform: this.platform,
      scopePriorities,
    });

    this.conflicts = validation.conflicts;
    this.shadows = validation.shadows.filter(
      (sh) =>
        this.scopes.has(sh.activeScope) && this.scopes.has(sh.shadowedScope),
    );

    if (this.conflictPolicy === "warn") {
      for (const c of validation.conflicts) {
        if (!this.warnedConflictIds.has(c.id)) {
          this.warnedConflictIds.add(c.id);
          console.warn(`[Project Baseplate Shortcuts] ${c.message}`, {
            existing: {
              id: c.existingId,
              label: c.existingLabel,
              source: c.existingSource,
            },
            incoming: {
              id: c.incomingId,
              label: c.incomingLabel,
              source: c.incomingSource,
            },
            scope: c.scope,
            combo: c.combo,
            kind: c.kind,
          });
        }
      }
    }

    this.cachedSnapshot = null;
    this.notify();
  }

  private notify(): void {
    for (const fn of this.listeners) {
      fn();
    }
  }

  private ensureWindowListener(): void {
    if (this.listenerAttached || typeof window === "undefined") return;
    window.addEventListener("keydown", this.handleKeyDown);
    this.listenerAttached = true;
  }

  private detachWindowListener(): void {
    if (!this.listenerAttached || typeof window === "undefined") return;
    window.removeEventListener("keydown", this.handleKeyDown);
    this.listenerAttached = false;
  }
}

export function createShortcutRegistry(
  options?: ShortcutRegistryOptions,
): ShortcutRegistry {
  return new ShortcutRegistry(options);
}

const GLOBAL_SINGLETON_KEY = "__baseplateShortcutRegistry__";

function getOrCreateGlobalRegistry(): ShortcutRegistry {
  const g = globalThis as Record<string, unknown>;
  if (g[GLOBAL_SINGLETON_KEY] instanceof ShortcutRegistry) {
    return g[GLOBAL_SINGLETON_KEY] as ShortcutRegistry;
  }
  const instance = new ShortcutRegistry();
  g[GLOBAL_SINGLETON_KEY] = instance;
  return instance;
}

export const shortcutRegistry = getOrCreateGlobalRegistry();
