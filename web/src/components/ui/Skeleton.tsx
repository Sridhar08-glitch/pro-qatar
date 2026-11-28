import { cx } from "@/lib/util/cx";
import s from "./Skeleton.module.css";

export function Skeleton({ width = "100%", height = 16, className }: { width?: number | string; height?: number | string; className?: string }) {
  return <span className={cx(s.sk, className)} style={{ width, height }} aria-hidden="true" />;
}
/** Loading placeholder for a list; announces loading once to assistive tech. */
export function SkeletonList({ rows = 4, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" style={{ display: "grid", gap: 12 }}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={64} />
      ))}
    </div>
  );
}
