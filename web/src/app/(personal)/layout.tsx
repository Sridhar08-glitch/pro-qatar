"use client";
import { RequireRole } from "@/components/auth/RequireRole";
import { PersonalFrame } from "@/features/personal/PersonalFrame";

export default function PersonalLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole roles={["individual", "employee"]}>
      <PersonalFrame>{children}</PersonalFrame>
    </RequireRole>
  );
}
