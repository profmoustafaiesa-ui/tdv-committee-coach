import React, { useId } from 'react';
import type { GlyphSpec, ShapeKind } from '../engines/visualPuzzleEngine';

interface Props {
  glyph: GlyphSpec;
  size?: number;
}

function renderBaseShape(
  shape: ShapeKind,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke: string,
  strokeWidth = 2.6
) {
  switch (shape) {
    case 'circle':
      return <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth={strokeWidth} />;
    case 'square':
      return (
        <rect
          x={cx - r * 0.88}
          y={cy - r * 0.88}
          width={r * 1.76}
          height={r * 1.76}
          rx={3}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    case 'triangle': {
      const p1 = `${cx},${cy - r}`;
      const p2 = `${cx + r * 0.94},${cy + r * 0.82}`;
      const p3 = `${cx - r * 0.94},${cy + r * 0.82}`;
      return <polygon points={`${p1} ${p2} ${p3}`} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />;
    }
    case 'diamond': {
      const pts = `${cx},${cy - r} ${cx + r * 0.88},${cy} ${cx},${cy + r} ${cx - r * 0.88},${cy}`;
      return <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />;
    }
    case 'hex': {
      const pts: string[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        pts.push(`${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`);
      }
      return <polygon points={pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />;
    }
    case 'pentagon': {
      const pts: string[] = [];
      for (let i = 0; i < 5; i++) {
        const a = ((Math.PI * 2) / 5) * i - Math.PI / 2;
        pts.push(`${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`);
      }
      return <polygon points={pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />;
    }
    case 'star': {
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        pts.push(`${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`);
      }
      return <polygon points={pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />;
    }
    case 'cross': {
      const w = r * 0.42;
      const d = `M ${cx - w} ${cy - r} H ${cx + w} V ${cy - w} H ${cx + r} V ${cy + w} H ${cx + w} V ${cy + r} H ${cx - w} V ${cy + w} H ${cx - r} V ${cy - w} H ${cx - w} Z`;
      return <path d={d} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeLinejoin="round" />;
    }
  }
}

export const VisualGlyphSvg: React.FC<Props> = ({ glyph, size = 84 }) => {
  const uid = useId().replace(/:/g, '');
  const color = glyph.color || '#0F4C3A';
  const stripeId = `stripe_${uid}`;

  const getFill = () => {
    if (glyph.fill === 'outline') return 'none';
    if (glyph.fill === 'striped') return `url(#${stripeId})`;
    return color;
  };

  if (glyph.kind === 'single') {
    const count = glyph.count || 1;
    const shape = glyph.shape || 'circle';
    const positions: [number, number, number][] =
      count === 1
        ? [[50, 50, 26]]
        : count === 2
        ? [
            [31, 50, 16],
            [69, 50, 16],
          ]
        : [
            [50, 28, 13.5],
            [30, 68, 13.5],
            [70, 68, 13.5],
          ];

    return (
      <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
        <defs>
          <pattern id={stripeId} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#FFFFFF" />
            <line x1="0" y1="0" x2="0" y2="8" stroke={color} strokeWidth="4" />
          </pattern>
        </defs>
        <g transform={`rotate(${glyph.rotation || 0} 50 50)`}>
          {positions.map(([cx, cy, r], idx) => (
            <React.Fragment key={idx}>
              {renderBaseShape(shape, cx, cy, r, getFill(), color)}
              {glyph.innerDot && (
                <circle cx={cx} cy={cy} r={3.6} fill={glyph.fill === 'solid' ? '#FFFFFF' : color} />
              )}
            </React.Fragment>
          ))}
        </g>
      </svg>
    );
  }

  if (glyph.kind === 'compound') {
    const arms = glyph.armAngles || [0, 90];
    const secCoords: Record<string, [number, number]> = {
      'top-right': [76, 24],
      'top-left': [24, 24],
      'bottom-right': [76, 76],
      'bottom-left': [24, 76],
    };
    const [sx, sy] = secCoords[glyph.secondaryPos || 'top-right'];
    const markerRad = ((glyph.markerAngle ?? 0) * Math.PI) / 180;
    const mx = 50 + 34 * Math.cos(markerRad);
    const my = 50 + 34 * Math.sin(markerRad);

    const transformStr = glyph.mirrored
      ? `translate(100 0) scale(-1 1) rotate(${glyph.rotation || 0} 50 50)`
      : `rotate(${glyph.rotation || 0} 50 50)`;

    return (
      <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
        <g transform={transformStr}>
          {/* Subtle frame guide */}
          <circle cx="50" cy="50" r="41" fill="none" stroke="#E7E2D4" strokeWidth="1.5" strokeDasharray="3 3" />
          {/* Asymmetric L/T arms */}
          {arms.map((deg, idx) => {
            const rad = (deg * Math.PI) / 180;
            const x2 = 50 + 34 * Math.cos(rad);
            const y2 = 50 + 34 * Math.sin(rad);
            return (
              <line
                key={idx}
                x1="50"
                y1="50"
                x2={x2}
                y2={y2}
                stroke={color}
                strokeWidth="7"
                strokeLinecap="round"
              />
            );
          })}
          {/* Flag bar on first arm to make chirality 100% unmistakable */}
          <line x1="50" y1="50" x2="50" y2="25" stroke={color} strokeWidth="3.5" strokeLinecap="round" />
          <polygon points="50,24 62,29 50,34" fill={glyph.markerColor || '#C59638'} />
          {/* Center pivot */}
          <circle cx="50" cy="50" r="7" fill="#FFFFFF" stroke={color} strokeWidth="3.5" />
          {/* Marker orb */}
          <circle cx={mx} cy={my} r="7.5" fill={glyph.markerColor || '#C59638'} stroke="#FFFFFF" strokeWidth="2" />
          {/* Corner secondary shape */}
          {renderBaseShape(
            glyph.secondaryShape || 'triangle',
            sx,
            sy,
            8.5,
            glyph.markerColor || '#C59638',
            color,
            1.8
          )}
        </g>
      </svg>
    );
  }

  if (glyph.kind === 'grid3x3') {
    const cells = glyph.cells || Array(9).fill(false);
    const cellColor = glyph.cellColor || '#0F4C3A';
    const cShape = glyph.cellShape || 'square';
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
        <rect x="8" y="8" width="84" height="84" rx="8" fill="#FAF8F3" stroke="#D2CBB9" strokeWidth="2" />
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => {
            const idx = r * 3 + c;
            const cx = 22 + c * 28;
            const cy = 22 + r * 28;
            const active = cells[idx];
            return (
              <g key={idx}>
                <rect
                  x={cx - 11}
                  y={cy - 11}
                  width="22"
                  height="22"
                  rx="4"
                  fill="#FFFFFF"
                  stroke="#E5DFD2"
                  strokeWidth="1.2"
                />
                {active &&
                  renderBaseShape(
                    cShape === 'diamond' ? 'diamond' : cShape === 'circle' ? 'circle' : 'square',
                    cx,
                    cy,
                    8,
                    cellColor,
                    cellColor,
                    1.2
                  )}
              </g>
            );
          })
        )}
      </svg>
    );
  }

  // 'orbit' (Visual Sequence)
  const pos = glyph.orbitPos ?? 0;
  const angle = (pos * Math.PI) / 4 - Math.PI / 2;
  const ox = 50 + 32 * Math.cos(angle);
  const oy = 48 + 32 * Math.sin(angle);
  const dots = glyph.ringDots ?? 0;

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="48" r="32" fill="none" stroke="#DDD6C5" strokeWidth="2.2" />
      <g transform={`rotate(${glyph.centerRot || 0} 50 48)`}>
        {renderBaseShape(glyph.centerShape || 'triangle', 50, 48, 15, 'none', color, 3)}
        <circle cx="50" cy="35" r="3" fill="#C59638" />
      </g>
      <circle cx={ox} cy={oy} r="8.5" fill={color} stroke="#FFFFFF" strokeWidth="2" />
      {dots > 0 &&
        Array.from({ length: dots }).map((_, i) => (
          <circle
            key={i}
            cx={50 - ((dots - 1) * 5.5) + i * 11}
            cy={92}
            r="3.2"
            fill="#C59638"
          />
        ))}
    </svg>
  );
};
