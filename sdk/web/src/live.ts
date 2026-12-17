import * as React from "react";
import { useQuery, type QueryKey } from "@tanstack/react-query";

/**
 * Opens an SSE event stream and triggers onEvent whenever a matching message arrives.
 * Automatically closes EventSource on unmount.
 */
export function useLiveStream(
  url: string,
  eventNames: string[],
  onEvent: (eventName: string, payload: unknown) => void,
  enabled = true,
) {
  const callbackRef = React.useRef(onEvent);
  React.useEffect(() => {
    callbackRef.current = onEvent;
  }, [onEvent]);

  const eventNamesKey = eventNames.join(",");

  React.useEffect(() => {
    if (!enabled || typeof window === "undefined" || !("EventSource" in window)) {
      return;
    }
    const es = new EventSource(url, { withCredentials: true });
    const names = eventNamesKey ? eventNamesKey.split(",") : [];
    const listeners = names.map((name) => {
      const handler = (ev: Event) => {
        const msg = ev as MessageEvent<string>;
        try {
          callbackRef.current(name, JSON.parse(msg.data));
        } catch {
          callbackRef.current(name, msg.data);
        }
      };
      es.addEventListener(name, handler);
      return { name, handler };
    });

    return () => {
      for (const { name, handler } of listeners) {
        es.removeEventListener(name, handler);
      }
      es.close();
    };
  }, [url, enabled, eventNamesKey]);
}

/**
 * React Query wrapper that automatically refetches when live SSE events arrive on streamUrl.
 */
export function useLiveQuery<TData>(
  queryKey: QueryKey,
  queryFn: () => Promise<TData>,
  options?: {
    streamUrl?: string;
    eventNames?: string[];
    enabled?: boolean;
    refetchIntervalMs?: number | false;
  },
) {
  const query = useQuery({
    queryKey,
    queryFn,
    enabled: options?.enabled ?? true,
    refetchInterval: options?.refetchIntervalMs ?? false,
  });

  useLiveStream(
    options?.streamUrl ?? "/api/system/notifications/stream",
    options?.eventNames ?? ["notification"],
    () => {
      void query.refetch();
    },
    Boolean((options?.enabled ?? true) && options?.streamUrl !== ""),
  );

  return query;
}
