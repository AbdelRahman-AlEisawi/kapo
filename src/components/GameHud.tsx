import React from 'react';
import { Camera, Pause, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot } from '../game/levels';
import { TacticalRadar } from './TacticalRadar';

interface GameHudProps {
  snap: HudSnapshot;
  onToggleMute: () => void;
  onToggleZoom: () => void;
  onPause: () => void;
  onHover: () => void;
}

const COMPASS_LABELS: Record<number, string> = {
  0: 'N',
  45: 'NE',
  90: 'E',
  135: 'SE',
  180: 'S',
  225: 'SW',
  270: 'W',
  315: 'NW',
};

export const GameHud: React.FC<GameHudProps> = ({
  snap,
  onToggleMute,
  onToggleZoom,
  onPause,
  onHover,
}) => {
  const hpPct = Math.max(0, Math.min(100, (snap.hp / snap.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (snap.ghostHp / snap.maxHp) * 100));
  const hpColor = hpPct > 55 ? '#35d07f' : hpPct > 28 ? '#f2a900' : '#e54832';
  const lowAmmo = snap.ammo <= 3;

  // Build compact compass ticks centered around player heading
  const ticks = [-60, -45, -30, -15, 0, 15, 30, 45, 60].map((offset) => {
    const raw = (Math.round(snap.headingDeg / 15) * 15 + offset + 360) % 360;
    const label = COMPASS_LABELS[raw] ?? String(raw);
    return { offset, label, isMain: raw % 90 === 0 };
  });

  const dmgArcRot =
    snap.damageIndicatorAngle !== null ? (snap.damageIndicatorAngle * 180) / Math.PI + 90 : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Subtle full-screen red/cyan edge damage vignette */}
      {snap.damageFlash > 0.02 && (
        <div
          className="fixed inset-0 transition-opacity duration-75"
          style={{
            opacity: Math.min(0.65, snap.damageFlash * 0.7),
            boxShadow: snap.inDangerZone
              ? 'inset 0 0 110px 26px rgba(42, 168, 255, 0.72)'
              : 'inset 0 0 110px 28px rgba(229, 72, 50, 0.78)',
          }}
        />
      )}

      {/* Center hit marker X + directional damage arc */}
      <div className="fixed inset-0 flex items-center justify-center">
        {snap.damageIndicatorAlpha > 0.04 && snap.damageIndicatorAngle !== null && (
          <svg
            width="140"
            height="140"
            viewBox="0 0 140 140"
            style={{
              position: 'absolute',
              transform: `rotate(${dmgArcRot}deg)`,
              opacity: Math.min(0.92, snap.damageIndicatorAlpha),
            }}
          >
            <path
              d="M 42 24 A 54 54 0 0 1 98 24"
              fill="none"
              stroke="#ff3d2e"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
          </svg>
        )}

        {snap.hitMarker > 0.04 && (
          <svg
            width="36"
            height="36"
            viewBox="0 0 36 36"
            style={{ opacity: Math.min(1, snap.hitMarker * 1.15) }}
          >
            <line x1="7" y1="7" x2="14" y2="14" stroke="#ffe478" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="29" y1="7" x2="22" y2="14" stroke="#ffe478" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="7" y1="29" x2="14" y2="22" stroke="#ffe478" strokeWidth="2.6" strokeLinecap="round" />
            <line x1="29" y1="29" x2="22" y2="22" stroke="#ffe478" strokeWidth="2.6" strokeLinecap="round" />
          </svg>
        )}
      </div>

      {/* Top HUD Row */}
      <div className="flex items-start justify-between px-3 pt-2.5 sm:px-5 sm:pt-3.5 gap-2">
        {/* Top-Right (in RTL start): Utility controls + Kill Feed */}
        <div className="flex flex-col items-start gap-2">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPause}
              onMouseEnter={onHover}
              title="إيقاف مؤقت (Esc)"
              className="tactical-btn-ghost tactical-cut-sm flex h-9 w-9 items-center justify-center cursor-pointer"
              aria-label="إيقاف مؤقت"
            >
              <Pause className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              onMouseEnter={onHover}
              title={snap.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              className="tactical-btn-ghost tactical-cut-sm flex h-9 w-9 items-center justify-center cursor-pointer"
              aria-label={snap.muted ? 'تشغيل الصوت' : 'كتم الصوت'}
            >
              {snap.muted ? <VolumeX className="h-4 w-4 text-[#e54832]" /> : <Volume2 className="h-4 w-4 text-[#f2a900]" />}
            </button>
            <button
              type="button"
              onClick={onToggleZoom}
              onMouseEnter={onHover}
              title={snap.cameraZoom === 'tactical' ? 'كاميرا قريبة' : 'كاميرا تكتيكية'}
              className="tactical-btn-ghost tactical-cut-sm hidden sm:flex h-9 w-9 items-center justify-center cursor-pointer"
              aria-label="تغيير زاوية الكاميرا"
            >
              <Camera className="h-4 w-4" />
            </button>
          </div>

          {/* Kill / Event Feed */}
          {snap.killFeed.length > 0 && (
            <div className="hidden sm:flex flex-col items-start gap-1">
              {snap.killFeed.map((item) => {
                const color =
                  item.tone === 'boss'
                    ? 'text-[#ff7b54] border-r-[#ff452e]'
                    : item.tone === 'kill'
                    ? 'text-[#ffe478] border-r-[#f2a900]'
                    : item.tone === 'crate'
                    ? 'text-[#72f0ae] border-r-[#35d07f]'
                    : item.tone === 'ammo'
                    ? 'text-[#87d9ff] border-r-[#3ec6ff]'
                    : 'text-[#eef2e8] border-r-white/40';
                return (
                  <div
                    key={item.id}
                    className={`border-r-2 pr-2 pl-2.5 py-0.5 text-xs font-bold ${color}`}
                    style={{ backgroundColor: 'rgba(8, 16, 24, 0.72)' }}
                  >
                    {item.text}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top-Center: PUBG Compass + Unboxed Numeric Match Strip + Boss Bar */}
        <div className="flex flex-col items-center gap-1 min-w-0">
          {/* Compass ribbon */}
          <div className="hidden md:flex items-center gap-3 px-4 pb-0.5 border-b border-white/15">
            {ticks.map((t) => (
              <span
                key={`${t.offset}-${t.label}`}
                className={`tabular-nums-mono text-[10px] text-shadow-crisp ${
                  t.offset === 0
                    ? 'text-[#f7c948] font-bold text-[11px]'
                    : t.isMain
                    ? 'text-white/90 font-bold'
                    : 'text-white/50'
                }`}
              >
                {t.label}
              </span>
            ))}
          </div>

          {/* Minimal unboxed match readout */}
          <div
            className="flex items-center gap-2.5 sm:gap-4 px-3 py-1 text-xs sm:text-[13px] font-bold text-shadow-crisp"
            style={{ backgroundColor: 'rgba(8, 15, 22, 0.56)' }}
          >
            <span className="text-[#f7c948] whitespace-nowrap">
              المرحلة <span className="tabular-nums-mono">{snap.stage + 1}/{snap.totalStages}</span>
            </span>
            <span className="text-white/25">·</span>
            <span className="text-[#eef2e8] whitespace-nowrap">
              السفن <span className="tabular-nums-mono text-[#ff6f59]">{snap.foesLeft}</span>
            </span>
            <span className="text-white/25">·</span>
            <span className="text-[#eef2e8] whitespace-nowrap">
              الصناديق <span className="tabular-nums-mono text-[#f7c948]">{snap.cratesLeft}</span>
            </span>
            <span className="hidden sm:inline text-white/25">·</span>
            <span className="hidden sm:inline text-[#eef2e8] whitespace-nowrap">
              النقاط <span className="tabular-nums-mono text-[#45e69a]">{snap.score}</span>
            </span>
          </div>

          {/* Stage 5 Boss Dreadnought Health Bar */}
          {snap.bossHp > 0 && (
            <div className="mt-1 w-56 sm:w-72">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#ff896b] text-shadow-crisp mb-0.5">
                <span>المدمرة القائدة</span>
                <span className="tabular-nums-mono">{snap.bossHp}/{snap.bossMaxHp}</span>
              </div>
              <div
                className="h-2.5 w-full overflow-hidden border border-[#ff452e]/70"
                style={{ backgroundColor: 'rgba(10, 14, 18, 0.85)' }}
              >
                <div
                  className="h-full transition-all duration-150"
                  style={{
                    width: `${Math.max(0, (snap.bossHp / Math.max(1, snap.bossMaxHp)) * 100)}%`,
                    background: 'linear-gradient(90deg, #e54832 0%, #ff9d00 100%)',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Top-Left (in RTL end): Tactical Radar */}
        <div className="shrink-0">
          <TacticalRadar
            playerX={snap.playerX}
            playerZ={snap.playerZ}
            playerAngle={snap.playerAngle}
            zoneRadius={snap.zoneRadius}
            inDangerZone={snap.inDangerZone}
            foeDots={snap.foeDots}
            crateDots={snap.crateDots}
          />
        </div>
      </div>

      {/* Bottom-Center: Slim PUBG-style Armor/HP Bar + Ammo Shell Counter */}
      <div className="fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-3">
        {/* Ammo counter */}
        <div
          className={`tactical-cut-sm flex items-center gap-2 px-3 py-1.5 border ${
            lowAmmo ? 'border-[#e54832]/85' : 'border-white/20'
          }`}
          style={{ backgroundColor: 'rgba(9, 16, 24, 0.88)' }}
        >
          <svg width="16" height="20" viewBox="0 0 16 20" aria-hidden="true">
            <path d="M5 18V7L8 2L11 7V18H5Z" fill={lowAmmo ? '#e54832' : '#f2a900'} />
            <rect x="4" y="16" width="8" height="2.5" fill="#d6dce0" />
          </svg>
          <span
            className={`tabular-nums-mono text-lg font-extrabold leading-none ${
              lowAmmo ? 'text-[#ff6f59]' : 'text-[#ffe478]'
            }`}
          >
            {snap.ammo}
          </span>
        </div>

        {/* Health / Armor bar with trailing ghost bar */}
        <div className="w-48 sm:w-64">
          <div className="flex items-center justify-between text-[11px] font-bold text-shadow-crisp mb-0.5 px-0.5">
            <span className="text-white/85">درع السفينة</span>
            <span className="tabular-nums-mono" style={{ color: hpColor }}>
              {snap.hp}
            </span>
          </div>
          <div
            className="relative h-3.5 w-full overflow-hidden border border-white/25 tactical-cut-sm"
            style={{ backgroundColor: 'rgba(8, 15, 22, 0.9)' }}
          >
            {/* Ghost damage lag */}
            <div
              className="absolute inset-y-0 right-0 transition-all duration-150"
              style={{ width: `${ghostPct}%`, backgroundColor: 'rgba(255, 255, 255, 0.35)' }}
            />
            {/* Active health */}
            <div
              className="absolute inset-y-0 right-0 transition-all duration-100"
              style={{ width: `${hpPct}%`, backgroundColor: hpColor }}
            />
            {/* Subtle segment ticks */}
            <div className="absolute inset-0 flex justify-evenly pointer-events-none">
              <div className="w-px h-full bg-black/35" />
              <div className="w-px h-full bg-black/35" />
              <div className="w-px h-full bg-black/35" />
            </div>
          </div>
        </div>
      </div>

      {/* Subtle corner score / mobile hint on small screens */}
      <div className="sm:hidden fixed top-[156px] left-3 text-[11px] font-bold text-[#45e69a] text-shadow-crisp">
        النقاط <span className="tabular-nums-mono">{snap.score}</span>
      </div>
    </div>
  );
};
