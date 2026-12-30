import React from 'react';
import { MinimapDot } from '../game/levels';

interface TacticalRadarProps {
  playerX: number;
  playerZ: number;
  playerAngle: number;
  zoneRadius: number;
  inDangerZone: boolean;
  foeDots: MinimapDot[];
  crateDots: MinimapDot[];
}

export const TacticalRadar: React.FC<TacticalRadarProps> = ({
  playerX,
  playerZ,
  playerAngle,
  zoneRadius,
  inDangerZone,
  foeDots,
  crateDots,
}) => {
  const size = 126;
  const half = size / 2;
  const scale = half * 0.86;
  const px = half + playerX * scale;
  const py = half + playerZ * scale;
  const zr = Math.max(8, zoneRadius * scale);
  const rotDeg = (playerAngle * 180) / Math.PI + 90;

  return (
    <div className="flex flex-col items-start gap-1.5 select-none">
      <div
        className={`relative overflow-hidden tactical-cut-sm border ${
          inDangerZone ? 'border-[#3ec6ff] shadow-[0_0_16px_rgba(62,198,255,0.45)]' : 'border-white/20'
        }`}
        style={{ width: size, height: size, backgroundColor: 'rgba(8, 16, 24, 0.86)' }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label="خريطة الرادار">
          {/* Subtle tactical grid */}
          <line x1={half} y1={0} x2={half} y2={size} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          <line x1={0} y1={half} x2={size} y2={half} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          <circle cx={half} cy={half} r={scale * 0.48} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          <circle cx={half} cy={half} r={scale * 0.96} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />

          {/* Storm zone outside mask ring */}
          <defs>
            <mask id="safeZoneMask">
              <rect x="0" y="0" width={size} height={size} fill="white" />
              <circle cx={half} cy={half} r={zr} fill="black" />
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width={size}
            height={size}
            fill="rgba(24, 118, 210, 0.32)"
            mask="url(#safeZoneMask)"
          />

          {/* Blue safe zone perimeter */}
          <circle
            cx={half}
            cy={half}
            r={zr}
            fill="none"
            stroke="#59d4ff"
            strokeWidth="1.6"
          />

          {/* Supply air-drop crates (gold squares) */}
          {crateDots.map((c, idx) => (
            <rect
              key={`c-${idx}`}
              x={half + c.x * scale - 2.6}
              y={half + c.z * scale - 2.6}
              width="5.2"
              height="5.2"
              fill="#f7c948"
              stroke="#0a121a"
              strokeWidth="0.7"
            />
          ))}

          {/* Enemy gunboats & Boss */}
          {foeDots.map((f, idx) =>
            f.boss ? (
              <polygon
                key={`b-${idx}`}
                points={`${half + f.x * scale},${half + f.z * scale - 5.5} ${half + f.x * scale + 5.5},${half + f.z * scale} ${half + f.x * scale},${half + f.z * scale + 5.5} ${half + f.x * scale - 5.5},${half + f.z * scale}`}
                fill="#ff452e"
                stroke="#ffd56b"
                strokeWidth="1.1"
              />
            ) : (
              <circle
                key={`f-${idx}`}
                cx={half + f.x * scale}
                cy={half + f.z * scale}
                r="3.2"
                fill="#e54832"
                stroke="#091017"
                strokeWidth="0.8"
              />
            )
          )}

          {/* Player chevron */}
          <g transform={`translate(${px}, ${py}) rotate(${rotDeg})`}>
            <polygon points="0,-5.8 4.4,4.4 0,2.2 -4.4,4.4" fill="#45e69a" stroke="#091017" strokeWidth="0.9" />
          </g>

          {/* Compass North label */}
          <text
            x={half}
            y="10"
            textAnchor="middle"
            fill="rgba(242,169,0,0.85)"
            fontSize="8.5"
            fontFamily="JetBrains Mono, monospace"
            fontWeight="700"
          >
            N
          </text>
        </svg>
      </div>

      {inDangerZone && (
        <div
          className="px-2 py-0.5 text-[11px] font-bold tracking-wide text-[#d9f5ff] border border-[#3ec6ff]/70"
          style={{ backgroundColor: 'rgba(13, 56, 98, 0.9)' }}
        >
          خارج المنطقة الآمنة!
        </div>
      )}
    </div>
  );
};
