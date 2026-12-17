export type ShortcutPlatform = "mac" | "other";

export type ShortcutFormTag =
  "INPUT" | "TEXTAREA" | "SELECT" | "CONTENTEDITABLE";

export type ShortcutOverlapKind = "EXACT" | "MODIFIER_ALIAS" | "CHORD_PREFIX";

export type ShortcutConflictPolicy = "warn" | "throw" | "replace" | "allow";

export interface ShortcutScopeOptions {
  /** Unique scope name (e.g. "global", "entity-page", "peek-drawer", "form:invoice") */
  name: string;
  /** Higher priority dispatches first and shadows lower scopes for matching combos. Default: 10 (global = 0). */
  priority?: number;
  /** When true, blocks shortcuts registered in scopes with lower priority while this scope is active. */
  exclusive?: boolean;
  /** Optional developer-facing description displayed in the Cheat Sheet & Inspector. */
  description?: string;
}

export interface ShortcutDefinition {
  /** Stable identifier for diagnostics and cheat-sheet ordering (e.g. "nav.open-launcher") */
  id: string;
  /** Key combo or list of equivalent combos (e.g. "mod+k", ["alt+w", "mod+w"], "g i") */
  combo: string | readonly string[];
  /** Human-readable action title shown in the shortcut guide & conflict alerts */
  label: string;
  /** Optional extended description */
  description?: string;
  /** Grouping category in the shortcut guide (e.g. "Workspace", "Navigation", "Table") */
  category?: string;
  /** Target scope name. Defaults to "global". */
  scope?: string;
  /** Toggle shortcut active state without unregistering */
  enabled?: boolean;
  /** Runtime predicate evaluated before firing handler */
  when?: () => boolean;
  /** Whether shortcut fires when focus is inside inputs/textareas/selects/contentEditable */
  enableOnFormTags?: boolean | readonly ShortcutFormTag[];
  /** Call event.preventDefault() when matched. Default: true */
  preventDefault?: boolean;
  /** Call event.stopPropagation() when matched. Default: true */
  stopPropagation?: boolean;
  /** Allow repeated events when key is held down. Default: false */
  allowRepeat?: boolean;
  /** Explicit opt-in to share a combo within the same scope without conflict warnings */
  allowConflict?: boolean;
  /** Allow firing even when a higher-priority exclusive modal/drawer scope is open */
  bypassExclusive?: boolean;
  /** Optional component/module source label shown in conflict reports */
  source?: string;
  /** Callback executed when shortcut matches */
  handler: (event: KeyboardEvent, matchedCombo: string) => void;
}

export interface RegisteredShortcutInfo {
  registrationId: number;
  id: string;
  combos: string[];
  canonicalCombos: string[];
  label: string;
  description?: string;
  category: string;
  scope: string;
  enabled: boolean;
  enableOnFormTags: boolean | readonly ShortcutFormTag[];
  allowConflict: boolean;
  bypassExclusive: boolean;
  source?: string;
  shadowedBy?: {
    scope: string;
    id: string;
    label: string;
    priority: number;
  };
}

export interface ActiveScopeInfo {
  name: string;
  priority: number;
  exclusive: boolean;
  description?: string;
  refCount: number;
  order: number;
}

export interface ShortcutConflict {
  id: string;
  kind: ShortcutOverlapKind;
  scope: string;
  combo: string;
  existingId: string;
  existingLabel: string;
  existingSource?: string;
  incomingId: string;
  incomingLabel: string;
  incomingSource?: string;
  message: string;
}

export interface ShortcutShadow {
  combo: string;
  activeScope: string;
  activeId: string;
  activeLabel: string;
  activePriority: number;
  shadowedScope: string;
  shadowedId: string;
  shadowedLabel: string;
  shadowedPriority: number;
}

export interface ShortcutValidationError {
  id: string;
  combo: string;
  error: string;
}

export interface ShortcutValidationResult {
  valid: boolean;
  conflicts: ShortcutConflict[];
  shadows: ShortcutShadow[];
  errors: ShortcutValidationError[];
}

export interface ShortcutInspectorSnapshot {
  platform: ShortcutPlatform;
  shortcuts: RegisteredShortcutInfo[];
  activeScopes: ActiveScopeInfo[];
  conflicts: ShortcutConflict[];
  shadows: ShortcutShadow[];
  pendingChord: {
    prefix: string;
    scope: string;
    expiresAt: number;
  } | null;
}
