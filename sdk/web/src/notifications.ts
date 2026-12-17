import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { executeGraphQL } from "./graphql";

export interface NotificationEntry {
  id: string;
  tenantId: string;
  userId: string;
  category: string;
  severity: string;
  title: string;
  body: string;
  actionUrl: string;
  isRead: boolean;
  isStarred: boolean;
  readAt?: string | null;
  createdAt: string;
}

export type NotificationFilter = "all" | "read" | "unread";

export interface UseNotificationsOptions {
  onNotification?: (entry: NotificationEntry) => void;
}

export function useNotifications(
  filter: NotificationFilter = "all",
  options?: UseNotificationsOptions,
) {
  const qc = useQueryClient();
  const onNotificationRef = React.useRef(options?.onNotification);
  React.useEffect(() => {
    onNotificationRef.current = options?.onNotification;
  }, [options?.onNotification]);

  const listQuery = useQuery({
    queryKey: ["system", "myNotifications", filter],
    queryFn: async () => {
      const res = await executeGraphQL<{
        myNotifications: NotificationEntry[];
      }>(
        "system",
        `query MyNotifications($filter: String, $limit: Int) {
          myNotifications(filter: $filter, limit: $limit) {
            id
            tenantId
            userId
            category
            severity
            title
            body
            actionUrl
            isRead
            isStarred
            readAt
            createdAt
          }
        }`,
        { filter, limit: 100 },
      );
      return res.myNotifications;
    },
  });

  const unreadQuery = useQuery({
    queryKey: ["system", "unreadNotificationCount"],
    queryFn: async () => {
      const res = await executeGraphQL<{ unreadNotificationCount: number }>(
        "system",
        `query UnreadNotificationCount { unreadNotificationCount }`,
      );
      return res.unreadNotificationCount;
    },
  });

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      return;
    }
    const es = new EventSource("/api/system/notifications/stream", {
      withCredentials: true,
    });
    es.onmessage = (event) => {
      void qc.invalidateQueries({ queryKey: ["system", "myNotifications"] });
      void qc.invalidateQueries({
        queryKey: ["system", "unreadNotificationCount"],
      });
      if (event.data && onNotificationRef.current) {
        try {
          const parsed = JSON.parse(event.data) as NotificationEntry;
          if (parsed && parsed.id) {
            onNotificationRef.current(parsed);
          }
        } catch {
          // ignore non-JSON keepalive frames
        }
      }
    };
    return () => {
      es.close();
    };
  }, [qc]);

  const invalidate = React.useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["system", "myNotifications"] });
    void qc.invalidateQueries({
      queryKey: ["system", "unreadNotificationCount"],
    });
  }, [qc]);

  const markReadMutation = useMutation({
    mutationFn: ({ id, isRead }: { id: string; isRead: boolean }) =>
      executeGraphQL<{ markNotificationRead: boolean }>(
        "system",
        `mutation MarkNotificationRead($id: ID!, $isRead: Boolean!) {
          markNotificationRead(id: $id, isRead: $isRead)
        }`,
        { id, isRead },
      ),
    onSuccess: invalidate,
  });

  const toggleStarMutation = useMutation({
    mutationFn: (id: string) =>
      executeGraphQL<{ toggleNotificationStar: boolean }>(
        "system",
        `mutation ToggleNotificationStar($id: ID!) {
          toggleNotificationStar(id: $id)
        }`,
        { id },
      ),
    onSuccess: invalidate,
  });

  const markAllReadMutation = useMutation({
    mutationFn: () =>
      executeGraphQL<{ markAllNotificationsRead: number }>(
        "system",
        `mutation MarkAllNotificationsRead { markAllNotificationsRead }`,
      ),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      executeGraphQL<{ deleteNotification: boolean }>(
        "system",
        `mutation DeleteNotification($id: ID!) {
          deleteNotification(id: $id)
        }`,
        { id },
      ),
    onSuccess: invalidate,
  });

  return {
    items: listQuery.data ?? [],
    unreadCount: unreadQuery.data ?? 0,
    isLoading: listQuery.isLoading,
    error: listQuery.error,
    refetch: listQuery.refetch,
    markRead: (id: string, isRead: boolean) =>
      markReadMutation.mutateAsync({ id, isRead }),
    toggleStar: (id: string) => toggleStarMutation.mutateAsync(id),
    markAllRead: () => markAllReadMutation.mutateAsync(),
    deleteNotification: (id: string) => deleteMutation.mutateAsync(id),
  };
}
