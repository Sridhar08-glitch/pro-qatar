"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notificationsApi } from "@/lib/api";
import type { NotificationItem } from "@/lib/api/types";
import { useAuth } from "@/components/auth/AuthProvider";

const KEY = ["notifications"] as const;

/** Notifications store: server state in TanStack Query, optimistic read marks, light polling while signed in. */
export function useNotifications() {
  const { status } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: ({ signal }) => notificationsApi.listNotifications(signal), enabled: status === "authenticated", refetchInterval: 60_000 });
  const patch = (fn: (n: NotificationItem) => NotificationItem) => qc.setQueryData<NotificationItem[]>(KEY, (cur) => (cur ?? []).map(fn));
  const markRead = useMutation({ mutationFn: (id: number) => notificationsApi.markNotificationRead(id), onMutate: (id) => patch((n) => (n.id === id ? { ...n, read: true } : n)) });
  const markAll = useMutation({ mutationFn: () => notificationsApi.markAllNotificationsRead(), onMutate: () => patch((n) => ({ ...n, read: true })) });
  const items = q.data ?? [];
  return { items, unread: items.filter((n) => !n.read).length, isLoading: q.isLoading, markRead: markRead.mutate, markAllRead: markAll.mutate };
}
