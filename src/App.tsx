import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { GameOverlays } from './components/GameOverlays';
import { SeaBattleEngine } from './game/engine';
import { HudSnapshot, LEVELS } from './game/levels';

const INITIAL_SNAPSHOT: HudSnapshot = {
  phase: 'title',
  stage: 0,
  totalStages: LEVELS.length,
  stageName: LEVELS[0].name,
  stageTip: LEVELS[0].tip,
  hp: 100,
  maxHp: 100,
  ghostHp: 100,
  ammo: 10,
  score: 0,
  best: 0,
  foesLeft: 0,
  cratesLeft: 0,
  zoneRadius: 1,
  zoneMaxRadius: 1.33,
  inDangerZone: false,
  bossHp: 0,
  bossMaxHp: 0,
  playerX: 0,
  playerZ: 0,
  playerAngle: -Math.PI / 2,
  foeDots: [],
  crateDots: [],
  muted: false,
  cameraZoom: 'tactical',
  kills: 0,
  correctAnswers: 0,
  totalAnswers: 0,
  streak: 0,
  hitMarker: 0,
  damageFlash: 0,
  quiz: null,
  killFeed: [],
  headingDeg: 0,
  webglError: false,
  damageIndicatorAngle: null,
  damageIndicatorAlpha: 0,
};

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SeaBattleEngine | null>(null);
  const [snap, setSnap] = useState<HudSnapshot>(INITIAL_SNAPSHOT);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const engine = new SeaBattleEngine(el, (nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  if (snap.webglError) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-[#081018] p-6 text-center">
        <div className="tactical-panel tactical-cut max-w-md p-6">
          <h1 className="text-2xl font-extrabold text-[#f2a900] mb-2">حرب البحار</h1>
          <p className="text-sm text-[#dce4ea]">
            تعذر تشغيل العرض ثلاثي الأبعاد (WebGL) على هذا المتصفح. جرّب فتح اللعبة في متصفح حديث مع تفعيل تسريع الرسوميات.
          </p>
        </div>
      </div>
    );
  }

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#081018]">
      {/* Isolated WebGL canvas mount point */}
      <div ref={containerRef} className="fixed inset-0 w-full h-full" />

      {/* Low-occlusion tactical HUD during active combat */}
      {snap.phase === 'playing' && (
        <GameHud
          snap={snap}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onToggleZoom={() => engineRef.current?.toggleCameraZoom()}
          onPause={() => engineRef.current?.pauseGame()}
          onHover={() => engineRef.current?.playButtonHover()}
        />
      )}

      {/* Title, Briefing, Quiz, Pause, Victory & Game Over Overlays */}
      <GameOverlays
        snap={snap}
        onStartBriefing={() => engineRef.current?.openBriefing()}
        onSelectStage={(idx) => engineRef.current?.selectStageFromTitle(idx)}
        onStartStage={() => engineRef.current?.startStage()}
        onAnswer={(opt) => engineRef.current?.submitQuizAnswer(opt)}
        onCloseQuiz={() => engineRef.current?.closeQuizAndResume()}
        onResume={() => engineRef.current?.resumeFromPause()}
        onNextStage={() => engineRef.current?.nextStage()}
        onRetryStage={() => engineRef.current?.retryStage()}
        onRestartCampaign={() => engineRef.current?.restartCampaign()}
        onBackToTitle={() => engineRef.current?.backToTitle()}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onHover={() => engineRef.current?.playButtonHover()}
      />
    </main>
  );
}
