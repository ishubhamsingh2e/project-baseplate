import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  shortcutRegistry,
  type ShortcutDefinition,
  type ShortcutInspectorSnapshot,
  type ShortcutScopeOptions,
} from "@/core/shortcuts";

/**
 * Registers a single keyboard shortcut cleanly into the centralized Project Baseplate ShortcutRegistry.
 * - Uses refs for `handler` and `when` so inline closures never re-register listeners.
 * - Automatically validates same-scope overlaps and unregisters on unmount.
 */
export function useShortcut(definition: ShortcutDefinition): void {
  const latestRef = useRef(definition);

  const handleRef = useRef<{ update: (d: ShortcutDefinition) => void } | null>(
    null,
  );
  const combosKey = Array.isArray(definition.combo)
    ? definition.combo.join("|")
    : definition.combo;
  const hasWhen = Boolean(definition.when);

  useEffect(() => {
    latestRef.current = definition;
  });

  useEffect(() => {
    const reg = shortcutRegistry.register({
      ...latestRef.current,
      handler: (event, matched) => latestRef.current.handler(event, matched),
      when: latestRef.current.when
        ? () => Boolean(latestRef.current.when?.())
        : undefined,
    });
    handleRef.current = reg;

    return () => {
      handleRef.current = null;
      reg.unregister();
    };
  }, [definition.id, combosKey, definition.scope]);

  // Keep reactive fields (`enabled`, `label`, `enableOnFormTags`, etc.) synchronized without churn
  const metaKey = [
    definition.label,
    definition.description ?? "",
    definition.category ?? "",
    String(definition.enabled ?? true),
    String(definition.enableOnFormTags ?? false),
    String(definition.preventDefault ?? true),
    String(definition.stopPropagation ?? false),
    String(definition.allowRepeat ?? false),
    String(definition.allowConflict ?? false),
    String(definition.bypassExclusive ?? false),
    definition.source ?? "",
    String(hasWhen),
  ].join("|");
  const latestMetaRef = useRef<string>(metaKey);
  const lastMetaRef = useRef<string>(metaKey);

  useEffect(() => {
    latestMetaRef.current = metaKey;
  });

  useEffect(() => {
    lastMetaRef.current = latestMetaRef.current;
  }, [definition.id, combosKey, definition.scope]);

  useEffect(() => {
    if (lastMetaRef.current === metaKey) return;
    lastMetaRef.current = metaKey;
    const current = latestRef.current;
    handleRef.current?.update({
      ...current,
      handler: (event, matched) => latestRef.current.handler(event, matched),
      when: hasWhen ? () => Boolean(latestRef.current.when?.()) : undefined,
    });
  }, [metaKey, hasWhen]);
}

/**
 * Registers a dynamic batch of shortcuts cleanly (e.g. module switcher Cmd+1..9 + shell commands).
 */
export function useShortcuts(definitions: readonly ShortcutDefinition[]): void {
  const latestRef = useRef(definitions);

  useEffect(() => {
    latestRef.current = definitions;
  });

  const signature = definitions
    .map((d) => {
      const c = Array.isArray(d.combo) ? d.combo.join(",") : d.combo;
      return `${d.id}:${c}:${d.scope || "global"}:${d.enabled !== false}`;
    })
    .join(";");

  useEffect(() => {
    const handles = latestRef.current.map((def, idx) =>
      shortcutRegistry.register({
        ...def,
        handler: (event, matched) => {
          const current = latestRef.current[idx];
          current?.handler(event, matched);
        },
        when: def.when
          ? () => Boolean(latestRef.current[idx]?.when?.())
          : undefined,
      }),
    );

    return () => {
      handles.forEach((h) => h.unregister());
    };
  }, [signature]);
}

export interface UseShortcutScopeOptions extends Omit<
  ShortcutScopeOptions,
  "name"
> {
  active?: boolean;
}

/**
 * Activates a named shortcut scope while mounted and `active !== false`.
 * Use `priority` and `exclusive: true` for drawers, modals, or active tool zones.
 */
export function useShortcutScope(
  name: string,
  options: UseShortcutScopeOptions = {},
): void {
  const {
    active = true,
    priority = 20,
    exclusive = false,
    description,
  } = options;

  useEffect(() => {
    if (!active || !name.trim()) return;
    return shortcutRegistry.activateScope({
      name,
      priority,
      exclusive,
      description,
    });
  }, [active, name, priority, exclusive, description]);
}

/**
 * Activates a shortcut scope automatically whenever DOM focus resides inside the bound container.
 */
export function useScopedShortcutContainer<
  T extends HTMLElement = HTMLDivElement,
>(
  name: string,
  options: Omit<UseShortcutScopeOptions, "active"> & { enabled?: boolean } = {},
) {
  const {
    enabled = true,
    priority = 40,
    exclusive = false,
    description,
  } = options;
  const [hasFocus, setHasFocus] = useState(false);
  const containerRef = useRef<T | null>(null);

  useShortcutScope(name, {
    active: enabled && hasFocus,
    priority,
    exclusive,
    description,
  });

  const onFocusCapture = useCallback(() => {
    setHasFocus(true);
  }, []);

  const onBlurCapture = useCallback((event: React.FocusEvent<HTMLElement>) => {
    const nextFocused = event.relatedTarget as Node | null;
    if (
      containerRef.current &&
      nextFocused &&
      containerRef.current.contains(nextFocused)
    ) {
      return;
    }
    setHasFocus(false);
  }, []);

  return {
    containerRef,
    hasFocus,
    containerProps: {
      ref: containerRef,
      onFocusCapture,
      onBlurCapture,
      "data-shortcut-scope": name,
      "data-shortcut-scope-active": hasFocus ? "true" : "false",
    },
  };
}

/**
 * Subscribes a UI component (such as the Shortcut Cheat Sheet or Conflict Inspector)
 * to live changes in active scopes, registered shortcuts, conflicts, shadows, and pending chords.
 */
export function useShortcutInspector(): ShortcutInspectorSnapshot {
  return useSyncExternalStore(
    shortcutRegistry.subscribe,
    shortcutRegistry.getSnapshot,
    shortcutRegistry.getSnapshot,
  );
}
