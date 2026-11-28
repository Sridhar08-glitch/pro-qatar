import { hueOf, initialsOf } from "@/lib/format";
import { cx } from "@/lib/util/cx";
import s from "./Avatar.module.css";

export function Avatar({ name, size = "md", className, decorative }: { name: string; size?: "sm" | "md" | "lg"; className?: string; decorative?: boolean }) {
  return (
    <span className={cx(s.avatar, size === "sm" && s.sm, size === "lg" && s.lg, className)} style={{ ["--h" as string]: hueOf(name) }} role={decorative ? undefined : "img"} aria-label={decorative ? undefined : name} aria-hidden={decorative || undefined} data-initials={decorative ? initialsOf(name) : undefined}>
      {decorative ? null : initialsOf(name)}
    </span>
  );
}
