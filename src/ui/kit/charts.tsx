import { useEffect, useRef, useState } from 'react';
import type { WeightPoint } from '../../contract.ts';
import { dayMonth, kg } from '../format.ts';

function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => e && setWidth(Math.max(60, Math.round(e.contentRect.width))));
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const describe = (points: WeightPoint[]) => `Weight: ${points.map((p) => `${dayMonth(p.day)} ${kg(p.kg)} kg`).join(', ')}`;

function scale(points: WeightPoint[], width: number, top: number, height: number, pad: number) {
  const values = points.map((p) => p.kg);
  const lo = Math.min(...values);
  const span = Math.max(...values) - lo || 1;
  const x = (i: number) => (points.length === 1 ? width / 2 : pad + (i * (width - pad * 2)) / (points.length - 1));
  const y = (v: number) => top + (1 - (v - lo) / span) * height;
  return { x, y, line: values.map((v, i) => `${x(i)},${y(v)}`).join(' ') };
}

/** A small trend line with no axes. */
export function Sparkline({ points, height = 34 }: { points: WeightPoint[]; height?: number }) {
  const [ref, width] = useWidth(160);
  if (!points.length) return null;
  const { x, y, line } = scale(points, width, 5, height - 10, 5);
  const last = points.length - 1;
  return (
    <div ref={ref} className="spark">
      <svg width={width} height={height} role="img" aria-label={describe(points)}>
        <polyline points={line} />
        {points.map((p, i) => <circle key={p.day} cx={x(i)} cy={y(p.kg)} r={i === last ? 4.5 : 2.5} className={i === last ? 'last' : ''} />)}
      </svg>
    </div>
  );
}

/** The full chart: values above the points, dates below. */
export function WeightChart({ points, height = 220 }: { points: WeightPoint[]; height?: number }) {
  const [ref, width] = useWidth(480);
  const { x, y, line } = scale(points, width, 30, height - 60, 26);
  const every = Math.ceil(points.length / Math.max(2, Math.floor(width / 64)));
  const last = points.length - 1;
  const shown = (i: number) => (last - i) % every === 0;
  return (
    <div ref={ref} className="chart">
      <svg width={width} height={height} role="img" aria-label={describe(points)}>
        <line className="axis" x1="0" x2={width} y1={height - 22} y2={height - 22} />
        <polyline points={line} />
        {points.map((p, i) => (
          <g key={p.day}>
            <circle cx={x(i)} cy={y(p.kg)} r={i === last ? 5.5 : 3.5} className={i === last ? 'last' : ''} />
            {shown(i) && (
              <>
                <text x={x(i)} y={y(p.kg) - 11} className="value">{kg(p.kg)}</text>
                <text x={x(i)} y={height - 6}>{dayMonth(p.day)}</text>
              </>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
