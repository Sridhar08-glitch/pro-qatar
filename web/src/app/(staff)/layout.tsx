"use client";
import { StaffLayoutShell } from "@/features/staff/StaffShell";

export default function StaffLayout({ children }: { children: React.ReactNode }) {
  return <StaffLayoutShell>{children}</StaffLayoutShell>;
}
