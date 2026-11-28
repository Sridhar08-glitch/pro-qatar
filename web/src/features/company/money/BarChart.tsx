"use client";
import { useFmt } from "../kit";

/** Demo SVG bar chart (single series, or stacked [a, b] money). Bars are keyboard focusable and carry a title tooltip. */
export function BarChart({ vals, labels, label, money }: { vals: (number | [number, number])[]; labels: string[]; label: string; money?: boolean }) {
  const f = useFmt();
  const w = 640;
  const pad = 56;
  const tot = (v: number | [number, number]) => (Array.isArray(v) ? v[0] + v[1] : v);
  const mx = Math.max(1, ...vals.map(tot)) * 1.12;
  const bw = (w - pad) / Math.max(vals.length, 1);
  const fmt = (n: number) => {
    const shown = money ? n / 100 : n;
    return shown >= 1000 ? `${f.num(Math.round(shown / 100) / 10)}${f.ar ? " ألف" : "k"}` : f.num(Math.round(shown));
  };
  return (
    <svg className="chart" viewBox="0 0 640 184" role="img" aria-label={label}>
      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <line className="gl" x1={pad} x2={w} y1={150 - t * 130} y2={150 - t * 130} />
          <text x={0} y={154 - t * 130}>
            {fmt(mx * t)}
          </text>
        </g>
      ))}
      {vals.map((v, i) => {
        const x = pad + i * bw + bw * 0.18;
        const ww = bw * 0.64;
        const last = i === vals.length - 1;
        const lab = labels[i] ?? "";
        return (
          <g key={i}>
            {Array.isArray(v) ? (
              <g tabIndex={0}>
                <title>{`${lab}: ${f.money(v[0])} + ${f.money(v[1])}`}</title>
                <rect className="b" x={x} y={150 - (v[0] / mx) * 130} width={ww} height={(v[0] / mx) * 130} rx={3} fill="var(--maroon-700)" />
                <rect className="b" x={x} y={150 - (v[0] / mx) * 130 - (v[1] / mx) * 130} width={ww} height={(v[1] / mx) * 130} rx={3} fill="var(--gold-500)" />
              </g>
            ) : (
              <rect className="b" tabIndex={0} x={x} y={150 - (v / mx) * 130} width={ww} height={(v / mx) * 130} rx={4} fill={last ? "var(--maroon-700)" : "color-mix(in srgb, var(--maroon-700) 40%, var(--surface))"}>
                <title>{`${lab}: ${money ? f.money(v) : f.num(v)}`}</title>
              </rect>
            )}
            {last ? (
              <text x={x + ww / 2} y={150 - (tot(v) / mx) * 130 - 6} textAnchor="middle" style={{ fill: "var(--ink)", fontWeight: 700 }}>
                {fmt(tot(v))}
              </text>
            ) : null}
            <text x={x + ww / 2} y={172} textAnchor="middle">
              {lab}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
