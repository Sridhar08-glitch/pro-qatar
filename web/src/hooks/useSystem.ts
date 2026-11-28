"use client";
import { useQuery } from "@tanstack/react-query";
import { systemApi } from "@/lib/api";

export function useSystemStatus() {
  return useQuery({ queryKey: ["system", "status"], queryFn: ({ signal }) => systemApi.getSystemStatus(signal), staleTime: 5 * 60_000 });
}
/** Business facts (name, phone, WhatsApp, address, hours, bank details) from the backend. Every field may be null: show a "not configured" state. */
export function useBusinessProfile() {
  return useQuery({ queryKey: ["system", "business-profile"], queryFn: ({ signal }) => systemApi.getBusinessProfile(signal), staleTime: 5 * 60_000 });
}
