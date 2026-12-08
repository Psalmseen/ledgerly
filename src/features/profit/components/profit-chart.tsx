"use client";

import { useState } from "react";
import { compactMoney, signedTicks } from "@/lib/chart";
import { formatMoney } from "@/lib/money";

type Point = {
  month: string;
  label: string;
  revenueCents: number;
  cogsCents: number;
  opexCents: number;
  netCents: number;
};

const W = 1040;
const H = 280;
const M = { top: 24, right: 8, bottom: 28, left: 56 };
const BAR_MAX = 24;
const R = 4;

/** Column rounded at its data end: the top for gains, the bottom for losses. */
function columnPath(x: number, y0: number, y1: number, w: number) {
  const h = Math.abs(y1 - y0);
  if (h < 0.5) return "";
  const r = Math.min(R, h, w / 2);
  if (y1 < y0) {
    return `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 + r} V${y0} Z`;
  }
  return `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 - r} V${y0} Z`;
}

const fullMonth = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

/** Net profit per month: gains above the zero line in blue, losses below in red. */
export function ProfitChart({ data, currency }: { data: Point[]; currency: string }) {
  const [active, setActive] = useState<number | null>(null);
  const values = data.map((d) => d.netCents);
  const ticks = signedTicks(Math.min(...values), Math.max(...values));
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const plotW = W - M.left - M.right;
  const plotH = H - M.top - M.bottom;
  const band = plotW / data.length;
  const barW = Math.min(BAR_MAX, band * 0.6);
  const y = (v: number) => M.top + ((hi - v) / (hi - lo)) * plotH;
  const last = data.length - 1;
  const money = (c: number) => formatMoney(c, currency);
  const hovered = active === null ? null : data[active];

  return (
    <figure className="space-y-3">
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={`Net profit per month, ${fullMonth(data[0].month)} to ${fullMonth(data[last].month)}`}
          onPointerLeave={() => setActive(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={M.left}
                x2={W - M.right}
                y1={y(t)}
                y2={y(t)}
                stroke={t === 0 ? "var(--muted-foreground)" : "var(--chart-grid)"}
                strokeOpacity={t === 0 ? 0.5 : 1}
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
            const loss = d.netCents < 0;
            return (
              <g
                key={d.month}
                tabIndex={0}
                role="graphics-symbol"
                aria-label={`${fullMonth(d.month)}: net ${loss ? "loss" : "profit"} ${money(Math.abs(d.netCents))}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="outline-none"
              >
                <rect
                  x={M.left + band * i}
                  y={M.top}
                  width={band}
                  height={plotH}
                  fill="transparent"
                />
                <path
                  d={columnPath(cx - barW / 2, y(0), y(d.netCents), barW)}
                  fill={loss ? "var(--chart-neg)" : "var(--chart-1)"}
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
                {i === last && d.netCents !== 0 && (
                  <text
                    x={cx}
                    y={loss ? y(d.netCents) + 14 : y(d.netCents) - 6}
                    textAnchor="middle"
                    className="fill-foreground text-[11px] font-medium"
                  >
                    {compactMoney(d.netCents, currency)}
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
            <div className="text-muted-foreground mb-1 text-xs">{fullMonth(hovered.month)}</div>
            <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-xs tabular-nums">
              <dt className="text-muted-foreground">Revenue</dt>
              <dd className="text-right">{money(hovered.revenueCents)}</dd>
              <dt className="text-muted-foreground">Cost of goods</dt>
              <dd className="text-right">−{money(hovered.cogsCents)}</dd>
              <dt className="text-muted-foreground">Expenses</dt>
              <dd className="text-right">−{money(hovered.opexCents)}</dd>
              <dt className="font-semibold">{hovered.netCents < 0 ? "Net loss" : "Net profit"}</dt>
              <dd className="text-right font-semibold">{money(hovered.netCents)}</dd>
            </dl>
          </div>
        )}
      </div>
      <details className="text-sm">
        <summary className="text-muted-foreground cursor-pointer select-none">
          View as table
        </summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full min-w-[32rem]">
            <thead className="text-muted-foreground text-left">
              <tr>
                <th className="py-1 font-medium">Month</th>
                <th className="py-1 text-right font-medium">Revenue</th>
                <th className="py-1 text-right font-medium">Cost of goods</th>
                <th className="py-1 text-right font-medium">Expenses</th>
                <th className="py-1 text-right font-medium">Net</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.month} className="border-t tabular-nums">
                  <td className="py-1">{fullMonth(d.month)}</td>
                  <td className="py-1 text-right">{money(d.revenueCents)}</td>
                  <td className="py-1 text-right">{money(d.cogsCents)}</td>
                  <td className="py-1 text-right">{money(d.opexCents)}</td>
                  <td className="py-1 text-right font-medium">{money(d.netCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
