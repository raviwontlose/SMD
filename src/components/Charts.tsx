import React, { useState } from 'react';

export interface SimpleBarDatum {
  label: string;
  value: number;
  secondaryValue?: number;
  hint?: string;
}

export function HorizontalBarList({
  items,
  primaryLabel = 'Value',
  barColor = 'bg-blue-700',
  emptyText = 'No data available for the selected filters.',
  onItemClick,
}: {
  items: SimpleBarDatum[];
  primaryLabel?: string;
  barColor?: string;
  emptyText?: string;
  onItemClick?: (label: string, idx: number) => void;
}) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));
  if (items.length === 0) {
    return <p className="text-sm text-slate-500 py-6 text-center">{emptyText}</p>;
  }
  return (
    <div className="space-y-3" aria-label={primaryLabel}>
      {items.map((item, idx) => {
        const pct = Math.round((item.value / maxVal) * 100);
        return (
          <div key={`${item.label}-${idx}`} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              {onItemClick ? (
                <button
                  type="button"
                  onClick={() => onItemClick(item.label, idx)}
                  className="font-medium text-slate-800 hover:text-blue-700 text-left truncate underline-offset-2 hover:underline"
                >
                  {item.label}
                </button>
              ) : (
                <span className="font-medium text-slate-800 truncate">{item.label}</span>
              )}
              <span className="font-mono-tabular text-slate-600 shrink-0">
                {item.value.toLocaleString('en-IN')}
                {item.hint ? ` · ${item.hint}` : ''}
              </span>
            </div>
            <div className="h-2 w-full bg-slate-100 rounded-sm overflow-hidden">
              <div
                className={`h-full ${barColor} transition-all duration-300`}
                style={{ width: `${Math.max(item.value > 0 ? 3 : 0, pct)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function DualBarSvgChart({
  data,
  seriesALabel,
  seriesBLabel,
  height = 220,
}: {
  data: Array<{ label: string; a: number; b: number }>;
  seriesALabel: string;
  seriesBLabel: string;
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (data.length === 0) {
    return <p className="text-sm text-slate-500 py-10 text-center">No chart data available for this range.</p>;
  }

  const maxVal = Math.max(1, ...data.flatMap((d) => [d.a, d.b]));
  const width = Math.max(480, data.length * 74);
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const slotW = plotW / data.length;
  const barW = Math.min(22, Math.max(8, (slotW - 14) / 2));

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-3 text-xs text-slate-600">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-blue-700 inline-block rounded-xs" />
            {seriesALabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-emerald-600 inline-block rounded-xs" />
            {seriesBLabel}
          </span>
        </div>
        {hoverIdx !== null && data[hoverIdx] && (
          <span className="font-mono-tabular text-slate-800">
            {data[hoverIdx].label}: {data[hoverIdx].a} / {data[hoverIdx].b}
          </span>
        )}
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto min-w-[460px]" role="img" aria-label={`${seriesALabel} vs ${seriesBLabel} chart`}>
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = padT + plotH * (1 - tick);
            const val = Math.round(maxVal * tick);
            return (
              <g key={tick}>
                <line x1={padL} y1={y} x2={width - padR} y2={y} stroke="#e2e8f0" strokeWidth="1" />
                <text x={padL - 6} y={y + 3} textAnchor="end" className="fill-slate-400 text-[10px]" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                  {val}
                </text>
              </g>
            );
          })}
          {data.map((d, i) => {
            const cx = padL + i * slotW + slotW / 2;
            const hA = (d.a / maxVal) * plotH;
            const hB = (d.b / maxVal) * plotH;
            return (
              <g
                key={d.label}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                className="cursor-default"
              >
                <rect
                  x={cx - barW - 2}
                  y={padT + plotH - hA}
                  width={barW}
                  height={Math.max(d.a > 0 ? 2 : 0, hA)}
                  fill="#1d4ed8"
                  rx="2"
                />
                <rect
                  x={cx + 2}
                  y={padT + plotH - hB}
                  width={barW}
                  height={Math.max(d.b > 0 ? 2 : 0, hB)}
                  fill="#16a34a"
                  rx="2"
                />
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-slate-600 text-[11px]"
                >
                  {d.label.length > 9 ? d.label.slice(0, 9) : d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
