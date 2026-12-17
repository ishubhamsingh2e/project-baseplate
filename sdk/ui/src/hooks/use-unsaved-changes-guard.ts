import * as React from "react";
import { useBlocker } from "react-router";

const DEFAULT_UNSAVED_MESSAGE =
  "You have unsaved changes. Are you sure you want to leave this page?";

/**
 * Page-level guard that warns users when navigating away or reloading/closing
 * the browser while a form or editor has unsaved changes.
 */
export function useUnsavedChangesGuard(
  isDirty: boolean,
  message: string = DEFAULT_UNSAVED_MESSAGE,
) {
  const bypassRef = React.useRef(false);

  React.useEffect(() => {
    if (!isDirty) {
      bypassRef.current = false;
      return;
    }
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (bypassRef.current) return;
      e.preventDefault();
      e.returnValue = message;
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, message]);

  const blocker = useBlocker(() => {
    if (!isDirty || bypassRef.current) {
      bypassRef.current = false;
      return false;
    }
    return !window.confirm(message);
  });

  React.useEffect(() => {
    if (blocker.state === "blocked") {
      blocker.reset();
    }
  }, [blocker]);

  const allowNavigation = React.useCallback(() => {
    bypassRef.current = true;
  }, []);

  return { allowNavigation };
}
