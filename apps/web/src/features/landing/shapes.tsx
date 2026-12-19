/**
 * Chart shapes drawn with plain elements and CSS clip-paths, so the landing page needs no icon or SVG
 * assets. Everything here is decorative.
 */

type Point = readonly [x: number, y: number];

const pct = (value: number) => `${value.toFixed(2)}%`;

/** A line with the area under it, scaled to its box. Values are 0 to 100 with 0 at the top. */
export function Sparkline({
  points,
  line = 'var(--lp-amber)',
  area = 'rgb(235 169 63 / 0.22)',
  className,
}: {
  points: readonly Point[];
  line?: string;
  area?: string;
  className?: string;
}) {
  const thickness = 3;
  const top = points.map(([x, y]) => `${pct(x)} ${pct(y)}`);
  const bottom = [...points].reverse().map(([x, y]) => `${pct(x)} ${pct(y + thickness)}`);
  const under = [
    ...top,
    `${pct(points.at(-1)?.[0] ?? 100)} 100%`,
    `${pct(points[0]?.[0] ?? 0)} 100%`,
  ];
  const last = points.at(-1) ?? [100, 0];

  return (
    <div aria-hidden="true" className={`relative ${className ?? ''}`}>
      <div
        className="absolute inset-0"
        style={{ background: area, clipPath: `polygon(${under.join(',')})` }}
      />
      <div
        className="absolute inset-0"
        style={{ background: line, clipPath: `polygon(${[...top, ...bottom].join(',')})` }}
      />
      <span
        className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ left: `${last[0]}%`, top: `${last[1] + thickness / 2}%`, background: line }}
      />
    </div>
  );
}

/** A ring split into coloured slices. `slices` are percentages in drawing order. */
export function Donut({
  slices,
  className,
}: {
  slices: readonly { value: number; color: string }[];
  className?: string;
}) {
  let from = 0;
  const stops = slices.map(({ value, color }) => {
    const stop = `${color} ${from}% ${from + value}%`;
    from += value;
    return stop;
  });
  return (
    <div
      aria-hidden="true"
      className={className}
      style={{
        borderRadius: '50%',
        background: `conic-gradient(${stops.join(',')}, transparent ${from}% 100%)`,
        mask: 'radial-gradient(circle, transparent 52%, #000 54%)',
        WebkitMask: 'radial-gradient(circle, transparent 52%, #000 54%)',
      }}
    />
  );
}
