import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  TIMEFRAME_LABELS,
  type ProgressMetric,
  type ProgressTimeframe,
  type ScoreTrendPoint,
} from '../../services/progressService';

const X_MIN = 56;
const X_MAX = 852;
const Y_TOP = 32;
const Y_BOT = 222;

const METRIC_LABELS: Record<ProgressMetric, string> = {
  pronunciation: 'Pronunciation',
  accuracy: 'Accuracy',
  completeness: 'Completeness',
};

const TIMEFRAMES: ReadonlyArray<ProgressTimeframe> = ['6h', '24h', '7d', '15d'];

export interface ProgressTrendChartProps {
  points: ScoreTrendPoint[];
  metric: ProgressMetric;
  onMetricChange: (metric: ProgressMetric) => void;
  timeframe?: ProgressTimeframe;
  onTimeframeChange?: (timeframe: ProgressTimeframe) => void;
  windowStartLabel: string;
  windowEndLabel: string;
}

interface PlottedPoint {
  x: number;
  y: number;
  val: number;
  dateLabel: string;
  sessionCount: number;
}

export function ProgressTrendChart({
  points,
  metric,
  onMetricChange,
  timeframe = '15d',
  onTimeframeChange,
  windowStartLabel,
  windowEndLabel,
}: ProgressTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Dynamically determine Y-axis floor (70..100 when all scores >= 70, else 0..100)
  const { minScore, midScore, maxScore } = useMemo(() => {
    const allVals = points
      .flatMap((p) => [p.pronunciation, p.accuracy, p.completeness])
      .filter((v): v is number => v !== null);
    const lowest = allVals.length > 0 ? Math.min(...allVals) : 70;
    if (lowest < 70) {
      return { minScore: 0, midScore: 50, maxScore: 100 };
    }
    return { minScore: 70, midScore: 85, maxScore: 100 };
  }, [points]);

  const plottedPoints = useMemo<PlottedPoint[]>(() => {
    const valid: PlottedPoint[] = [];
    for (const pt of points) {
      const val = pt[metric];
      if (val === null || val === undefined) continue;
      const clamped = Math.max(minScore, Math.min(maxScore, val));
      const ratio =
        typeof pt.x_ratio === 'number'
          ? Math.max(0, Math.min(1, pt.x_ratio))
          : pt.day_index / 14;
      const x = X_MIN + ratio * (X_MAX - X_MIN);
      const y = Y_BOT - ((clamped - minScore) / (maxScore - minScore)) * (Y_BOT - Y_TOP);
      valid.push({
        x,
        y,
        val: Math.round(val),
        dateLabel: pt.date_label,
        sessionCount: pt.session_count,
      });
    }
    return valid;
  }, [points, metric, minScore, maxScore]);

  const pathD = useMemo(() => {
    return plottedPoints
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
  }, [plottedPoints]);

  const activePoint = hoveredIdx !== null ? plottedPoints[hoveredIdx] ?? null : null;

  const tabs: ReadonlyArray<{ value: ProgressMetric; label: string }> = [
    { value: 'pronunciation', label: 'Pronunciation' },
    { value: 'accuracy', label: 'Accuracy' },
    { value: 'completeness', label: 'Completeness' },
  ];

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h2
            id="journey-heading"
            className="font-display text-headline-lg-mobile md:text-headline-lg text-forest-green text-balance"
          >
            Your speaking journey
          </h2>
          <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums">
            {TIMEFRAME_LABELS[timeframe].long.toUpperCase()} · {windowStartLabel} – {windowEndLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm self-start md:self-auto">
          {onTimeframeChange && (
            <div
              id="timeframe-tabs"
              role="group"
              aria-label="Select time frame"
              className="inline-flex items-center rounded-full bg-light-surface-container border border-light-outline-variant p-1"
            >
              {TIMEFRAMES.map((tf) => {
                const active = tf === timeframe;
                return (
                  <button
                    key={tf}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setHoveredIdx(null);
                      onTimeframeChange(tf);
                    }}
                    className={`rounded-full px-gutter-sm py-gutter-xs font-mono text-mono-sm uppercase transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                      active
                        ? 'bg-forest-green text-on-forest-green'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {TIMEFRAME_LABELS[tf].short}
                  </button>
                );
              })}
            </div>
          )}

        {/* Motion Primitives / Slide Tabs Metric Selector */}
        <div
          id="metric-tabs"
          role="tablist"
          aria-label="Select score metric"
          className="relative inline-grid grid-flow-col auto-cols-fr rounded-full bg-light-surface-container border border-light-outline-variant p-1 self-start md:self-auto"
        >
          {tabs.map((tab, idx) => {
            const isSelected = tab.value === metric;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setHoveredIdx(null);
                  onMetricChange(tab.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    onMetricChange(tabs[(idx + 1) % tabs.length].value);
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    onMetricChange(tabs[(idx - 1 + tabs.length) % tabs.length].value);
                  }
                }}
                className={`relative z-10 rounded-full px-gutter-md py-gutter-xs font-label text-label-lg transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-green ${
                  isSelected ? 'text-forest-green' : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="progress-metric-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-light-surface-container-lowest border border-light-outline-variant/80 -z-10"
                  />
                )}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        </div>
      </div>

      <div className="relative w-full pt-gutter-sm">
        {activePoint && (
          <div
            id="chart-tooltip"
            role="status"
            aria-live="polite"
            style={{
              left: `clamp(12px, calc(${((activePoint.x / 880) * 100).toFixed(1)}% - 56px), calc(100% - 160px))`,
              top: `max(0px, calc(${((activePoint.y / 280) * 100).toFixed(1)}% - 76px))`,
            }}
            className="absolute z-20 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm flex flex-col gap-gutter-xs pointer-events-none"
          >
            <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant tabular-nums">
              {activePoint.dateLabel}
              {activePoint.sessionCount > 1 ? ` · ${activePoint.sessionCount} SESSIONS` : ''}
            </span>
            <div className="flex items-baseline gap-gutter-sm">
              <span className="font-title text-title-lg text-forest-green tabular-nums">
                {activePoint.val}%
              </span>
              <span className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                {METRIC_LABELS[metric].toUpperCase()}
              </span>
            </div>
          </div>
        )}

        <svg
          id="progress-chart-svg"
          viewBox="0 0 880 280"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label={`15-day ${METRIC_LABELS[metric]} trend chart`}
        >
          <line x1="48" y1="32" x2="856" y2="32" stroke="#C1C8C2" strokeOpacity="0.55" strokeWidth="1" />
          <line x1="48" y1="127" x2="856" y2="127" stroke="#C1C8C2" strokeOpacity="0.55" strokeWidth="1" />
          <line x1="48" y1="222" x2="856" y2="222" stroke="#C1C8C2" strokeOpacity="0.55" strokeWidth="1" />

          <text x="34" y="36" textAnchor="end" fill="#727973" fontFamily="Spline Sans Mono, monospace" fontSize="11">
            {maxScore}
          </text>
          <text x="34" y="131" textAnchor="end" fill="#727973" fontFamily="Spline Sans Mono, monospace" fontSize="11">
            {midScore}
          </text>
          <text x="34" y="226" textAnchor="end" fill="#727973" fontFamily="Spline Sans Mono, monospace" fontSize="11">
            {minScore}
          </text>

          <text x="56" y="256" textAnchor="start" fill="#727973" fontFamily="Spline Sans Mono, monospace" fontSize="11">
            {windowStartLabel}
          </text>
          <text x="852" y="256" textAnchor="end" fill="#727973" fontFamily="Spline Sans Mono, monospace" fontSize="11">
            {windowEndLabel}
          </text>

          {plottedPoints.length > 1 && (
            <motion.path
              key={`${metric}-${pathD}`}
              d={pathD}
              fill="none"
              stroke="#1B3B2B"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            />
          )}

          {plottedPoints.map((coord, idx) => {
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={`${coord.dateLabel}-${idx}`}
                tabIndex={0}
                role="button"
                aria-label={`${coord.dateLabel}: ${coord.val}% ${METRIC_LABELS[metric]}`}
                className="cursor-pointer focus:outline-none"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
              >
                <circle cx={coord.x} cy={coord.y} r="14" fill="transparent" />
                <circle
                  cx={coord.x}
                  cy={coord.y}
                  r={isHovered ? 6 : 4.5}
                  fill={isHovered ? '#C8EA2B' : '#FEF9EE'}
                  stroke="#1B3B2B"
                  strokeWidth="2"
                  className="transition-all duration-150"
                />
              </g>
            );
          })}
        </svg>

        {plottedPoints.length === 0 && (
          <p className="mt-gutter-sm font-mono text-mono-sm uppercase text-light-on-surface-variant text-center">
            NO COMPLETED ASSESSMENTS IN THE {TIMEFRAME_LABELS[timeframe].long.toUpperCase()} YET.
          </p>
        )}
      </div>
    </div>
  );
}
