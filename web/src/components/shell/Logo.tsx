import Link from "next/link";
import { cx } from "@/lib/util/cx";
import s from "./shell.module.css";

/** Logo mark (SVG) + wordmark. The brand name comes from the caller (BusinessProfile) and falls back to the product name. */
export function Logo({ href = "/", name = "ProQatar", sub, light }: { href?: string; name?: string; sub?: string; light?: boolean }) {
  return (
    <Link href={href} className={cx(s.logo, light && s.logoLight)}>
      <span className={s.mark} aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 22V10h7a4 4 0 0 1 0 8h-4" />
        </svg>
      </span>
      <span className={s.wordmark}>
        {name}
        {sub ? <small>{sub}</small> : null}
      </span>
    </Link>
  );
}
