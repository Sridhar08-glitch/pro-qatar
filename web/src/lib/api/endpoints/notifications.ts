import { api } from "../client";
import { results } from "../mappers";
import type { NotificationItem, Page } from "../types";

export function listNotifications(signal?: AbortSignal): Promise<NotificationItem[]> {
  return api<Page<NotificationItem> | NotificationItem[]>("/notifications/", { signal }).then(results);
}
export function markNotificationRead(id: number): Promise<void> {
  return api<void>(`/notifications/${id}/read/`, { method: "POST" });
}
export function markAllNotificationsRead(): Promise<void> {
  return api<void>("/notifications/read-all/", { method: "POST" });
}
