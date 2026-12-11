import React, { useState } from 'react';
import { DimensionKey } from '../types/bdc';
import { DIMENSION_LABELS, DIMENSION_ORDER, DIMENSION_SHORT_LABELS } from '../utils/calculations';

const DIM_COLORS: Record<DimensionKey, string> = {
  resultados_calidad: '#0f766e',
  responsabilidad_autonomia: '#0369a1',
  colaboracion_comunicacion: '#4338ca',
  proactividad_aprendizaje: '#b45309',
  valores_cultura: '#334155',
};

interface LineChartProps {
  series: Array<{
    periodLabel: string;
    values: Partial<Record<DimensionKey, number>>;
  }>;
  title?: string;
}

export const DimensionLineChart: React.FC<LineChartProps> = ({ series, title }) => {
  const [highlightedDim, setHighlightedDim] = useState<DimensionKey | null>(null);

  if (series.length === 0) {
    return (
      <div className="p-6 text-center text-xs text-slate-500 border border-slate-200 rounded-xl">
        Sin datos suficientes para graficar evolución.
      </div>
    );
  }

  const width = 560;
  const height = 220;
  const padLeft = 36;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx: number) =>
    series.length === 1 ? padLeft + plotW / 2 : padLeft + (idx / (series.length - 1)) * plotW;

  const getY = (val: number) => {
    const clamped = Math.max(1, Math.min(5, val));
    return padTop + ((5 - clamped) / 4) * plotH;
  };

  return (
    <div className="space-y-4">
      {title && <h3 className="text-sm font-semibold text-slate-900">{title}</h3>}

      <div className="flex flex-wrap gap-3">
        {DIMENSION_ORDER.map((dim) => {
          const isActive = highlightedDim === null || highlightedDim === dim;
          return (
            <button
              key={dim}
              type="button"
              onClick={() => setHighlightedDim((prev) => (prev === dim ? null : dim))}
              className={`inline-flex items-center gap-1.5 text-xs transition-opacity ${
                isActive ? 'opacity-100 text-slate-800 font-medium' : 'opacity-40 text-slate-500'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: DIM_COLORS[dim] }}
              />
              <span>{DIMENSION_SHORT_LABELS[dim]}</span>
            </button>
          );
        })}
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[360px] h-auto">
          {[1, 2, 3, 4, 5].map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={tick === 3 ? '0' : '3 3'}
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {series.map((s, idx) => (
            <text
              key={s.periodLabel}
              x={getX(idx)}
              y={height - 8}
              textAnchor="middle"
              className="fill-slate-500 text-[11px]"
            >
              {s.periodLabel}
            </text>
          ))}

          {DIMENSION_ORDER.map((dim) => {
            const pts = series
              .map((s, idx) => {
                const v = s.values[dim];
                return typeof v === 'number' ? { x: getX(idx), y: getY(v), v } : null;
              })
              .filter((p): p is { x: number; y: number; v: number } => p !== null);

            if (pts.length === 0) return null;
            const pathD = pts
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
              .join(' ');
            const isHighlighted = highlightedDim === null || highlightedDim === dim;

            return (
              <g key={dim} opacity={isHighlighted ? 1 : 0.18}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={DIM_COLORS[dim]}
                  strokeWidth={highlightedDim === dim ? 2.8 : 2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {pts.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={highlightedDim === dim ? 4.2 : 3.2}
                    fill="#ffffff"
                    stroke={DIM_COLORS[dim]}
                    strokeWidth={2}
                  >
                    <title>{`${DIMENSION_LABELS[dim]}: ${p.v.toFixed(1)}`}</title>
                  </circle>
                ))}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

interface RadarChartProps {
  selfValues?: Partial<Record<DimensionKey, number>>;
  leaderValues?: Partial<Record<DimensionKey, number>>;
}

export const DimensionRadarChart: React.FC<RadarChartProps> = ({ selfValues, leaderValues }) => {
  const size = 280;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = 88;
  const levels = [1, 2, 3, 4, 5];

  const getPoint = (dimIdx: number, val: number) => {
    const angle = -Math.PI / 2 + (dimIdx * 2 * Math.PI) / DIMENSION_ORDER.length;
    const r = (Math.max(0, Math.min(5, val)) / 5) * maxR;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const buildPolygon = (values?: Partial<Record<DimensionKey, number>>) => {
    if (!values) return '';
    const hasAny = DIMENSION_ORDER.some((d) => typeof values[d] === 'number');
    if (!hasAny) return '';
    return DIMENSION_ORDER.map((d, idx) => {
      const pt = getPoint(idx, values[d] ?? 0);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    }).join(' ');
  };

  const selfPoly = buildPolygon(selfValues);
  const leaderPoly = buildPolygon(leaderValues);
  const hasLeader = Boolean(leaderPoly);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4 text-xs">
        <span className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
          <span
            className={`w-2.5 h-2.5 rounded-sm ${hasLeader ? 'bg-slate-400' : 'bg-teal-700'}`}
          />
          <span>Autoevaluación</span>
        </span>
        {hasLeader && (
          <span className="inline-flex items-center gap-1.5 text-slate-900 font-medium">
            <span className="w-2.5 h-2.5 rounded-sm bg-teal-700" />
            <span>Valoración del líder</span>
          </span>
        )}
      </div>

      <svg viewBox={`0 0 ${size} ${size}`} className="w-full max-w-[280px] mx-auto h-auto">
        {levels.map((lvl) => {
          const pts = DIMENSION_ORDER.map((_, idx) => {
            const p = getPoint(idx, lvl);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ');
          return (
            <polygon
              key={lvl}
              points={pts}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth={1}
            />
          );
        })}

        {DIMENSION_ORDER.map((dim, idx) => {
          const outer = getPoint(idx, 5);
          const labelPt = getPoint(idx, 6.0);
          return (
            <g key={dim}>
              <line x1={cx} y1={cy} x2={outer.x} y2={outer.y} stroke="#e2e8f0" strokeWidth={1} />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-slate-600 text-[10px] font-medium"
              >
                {DIMENSION_SHORT_LABELS[dim]}
              </text>
            </g>
          );
        })}

        {selfPoly && (
          <polygon
            points={selfPoly}
            fill={hasLeader ? 'rgba(100, 116, 139, 0.16)' : 'rgba(15, 118, 110, 0.18)'}
            stroke={hasLeader ? '#64748b' : '#0f766e'}
            strokeWidth={hasLeader ? 1.75 : 2.2}
          />
        )}

        {leaderPoly && (
          <polygon
            points={leaderPoly}
            fill="rgba(15, 118, 110, 0.2)"
            stroke="#0f766e"
            strokeWidth={2.2}
          />
        )}
      </svg>
    </div>
  );
};
