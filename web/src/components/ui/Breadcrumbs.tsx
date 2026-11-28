import Link from "next/link";
import s from "./Breadcrumbs.module.css";

export interface Crumb {
  label: string;
  href?: string;
}
export function Breadcrumbs({ items, label }: { items: Crumb[]; label: string }) {
  return (
    <nav aria-label={label}>
      <ol className={s.list}>
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return <li key={`${c.label}-${i}`}>{c.href && !last ? <Link href={c.href}>{c.label}</Link> : <span aria-current={last ? "page" : undefined}>{c.label}</span>}</li>;
        })}
      </ol>
    </nav>
  );
}
