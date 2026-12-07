"use client";

import { useState } from "react";
import { compactMoney, niceTicks } from "@/lib/chart";
import { formatMoney } from "@/lib/money";

type Point = { month: string; label: string; cents: number };

const W = 720;
const H = 260;
const M = { top: 24, right: 8, bottom: 28, left: 56 };
const BAR_MAX = 24;
const R = 4;

/** Top-rounded column path, square at the baseline. */
function columnPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return "";
  const r = Math.min(R, h, w / 2);
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`;
}

export function RevenueChart({ data, currency }: { data: Point[]; currency: string }) {
  const [active, setActive] = useState<number | null>(null);
  const ticks = niceTicks(Math.max(...data.map((d) => d.cents)));
  const top = ticks[ticks.length - 1];
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const band = plotW / data.length;
  const barW = Math.min(BAR_MAX, band * 0.6);
  const y = (v: number) => M.top + plotH - (v / top) * plotH;
  const last = data.length - 1;
  const hovered = active === null ? null : data[active];
  const fullMonth = (m: string) =>
    new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <figure className="space-y-3">
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={`Cash received per month, ${fullMonth(data[0].month)} to ${fullMonth(data[last].month)}`}
          onPointerLeave={() => setActive(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={M.left}
                x2={W - M.right}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--chart-grid)"
                strokeWidth={1}
              />
              <text
                x={M.left - 8}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
                className="fill-muted-foreground text-[11px] tabular-nums"
              >
                {compactMoney(t, currency)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = M.left + band * i + band / 2;
            const h = plotH - (y(d.cents) - M.top);
            return (
              <g
                key={d.month}
                tabIndex={0}
                role="graphics-symbol"
                aria-label={`${fullMonth(d.month)}: ${formatMoney(d.cents, currency)}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="outline-none"
              >
                {/* Hit target: the whole band, taller than the bar. */}
                <rect
                  x={M.left + band * i}
                  y={M.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                />
                <path
                  d={columnPath(cx - barW / 2, y(d.cents), barW, h)}
                  fill="var(--chart-1)"
                  opacity={active === null || active === i ? 1 : 0.45}
                />
                <text
                  x={cx}
                  y={H - M.bottom + 16}
                  textAnchor="middle"
                  className={`text-[11px] ${active === i ? "fill-foreground" : "fill-muted-foreground"}`}
                >
                  {d.label}
                </text>
                {i === last && d.cents > 0 && (
                  <text
                    x={cx}
                    y={y(d.cents) - 6}
                    textAnchor="middle"
                    className="fill-foreground text-[11px] font-medium"
                  >
                    {compactMoney(d.cents, currency)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {hovered && active !== null && (
          <div
            className="bg-popover text-popover-foreground pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border px-3 py-2 text-sm whitespace-nowrap shadow-md"
            style={{ left: `${((M.left + band * active + band / 2) / W) * 100}%` }}
          >
            <div className="font-semibold tabular-nums">{formatMoney(hovered.cents, currency)}</div>
            <div className="text-muted-foreground text-xs">{fullMonth(hovered.month)}</div>
          </div>
        )}
      </div>
      <details className="text-sm">
        <summary className="text-muted-foreground cursor-pointer select-none">
          View as table
        </summary>
        <table className="mt-2 w-full max-w-sm">
          <thead className="text-muted-foreground text-left">
            <tr>
              <th className="py-1 font-medium">Month</th>
              <th className="py-1 text-right font-medium">Cash received</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.month} className="border-t">
                <td className="py-1">{fullMonth(d.month)}</td>
                <td className="py-1 text-right tabular-nums">{formatMoney(d.cents, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
