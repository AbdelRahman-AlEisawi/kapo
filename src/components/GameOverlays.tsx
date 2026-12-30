import React from 'react';
import { Award, CheckCircle2, Play, RotateCcw, ShieldAlert, Volume2, VolumeX, XCircle } from 'lucide-react';
import { HudSnapshot, LEVELS } from '../game/levels';

interface GameOverlaysProps {
  snap: HudSnapshot;
  onStartBriefing: () => void;
  onSelectStage: (stageIdx: number) => void;
  onStartStage: () => void;
  onAnswer: (opt: string) => void;
  onCloseQuiz: () => void;
  onResume: () => void;
  onNextStage: () => void;
  onRetryStage: () => void;
  onRestartCampaign: () => void;
  onBackToTitle: () => void;
  onToggleMute: () => void;
  onHover: () => void;
}

const TitleEmblem: React.FC = () => (
  <svg width="78" height="78" viewBox="0 0 80 80" className="mx-auto mb-2 drop-shadow-[0_6px_18px_rgba(0,0,0,0.8)]" aria-hidden="true">
    <circle cx="40" cy="40" r="34" fill="rgba(10,18,26,0.72)" stroke="#f2a900" strokeWidth="2.2" />
    <circle cx="40" cy="40" r="27" fill="none" stroke="rgba(242,169,0,0.4)" strokeWidth="1" strokeDasharray="5 4" />
    {/* Crosshair ticks */}
    <line x1="40" y1="2" x2="40" y2="12" stroke="#f2a900" strokeWidth="2.5" />
    <line x1="40" y1="68" x2="40" y2="78" stroke="#f2a900" strokeWidth="2.5" />
    <line x1="2" y1="40" x2="12" y2="40" stroke="#f2a900" strokeWidth="2.5" />
    <line x1="68" y1="40" x2="78" y2="40" stroke="#f2a900" strokeWidth="2.5" />
    {/* Anchor / naval silhouette */}
    <path
      d="M40 20V53M31 28H49M25 46C25 53.5 31.8 59 40 59C48.2 59 55 53.5 55 46M22 48L25 43L29 48M51 48L55 43L58 48"
      fill="none"
      stroke="#ffe478"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="40" cy="20" r="3.4" fill="#f2a900" />
  </svg>
);

export const GameOverlays: React.FC<GameOverlaysProps> = ({
  snap,
  onStartBriefing,
  onSelectStage,
  onStartStage,
  onAnswer,
  onCloseQuiz,
  onResume,
  onNextStage,
  onRetryStage,
  onRestartCampaign,
  onBackToTitle,
  onToggleMute,
  onHover,
}) => {
  const accuracy =
    snap.totalAnswers > 0 ? Math.round((snap.correctAnswers / snap.totalAnswers) * 100) : 0;

  if (snap.phase === 'title') {
    return (
      <div className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 title-vignette menu-scanlines">
        {/* Top corner audio toggle + best score */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onToggleMute}
            onMouseEnter={onHover}
            className="tactical-btn-ghost tactical-cut-sm flex h-10 px-3 items-center gap-2 text-xs font-bold cursor-pointer"
          >
            {snap.muted ? (
              <>
                <VolumeX className="h-4 w-4 text-[#e54832]" />
                <span>الصوت مكتوم</span>
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4 text-[#f2a900]" />
                <span>الصوت مفعل</span>
              </>
            )}
          </button>

          {snap.best > 0 && (
            <div className="text-xs sm:text-sm font-bold text-[#ffe478] text-shadow-crisp flex items-center gap-1.5">
              <Award className="h-4 w-4 text-[#f2a900]" />
              <span>الأعلى:</span>
              <span className="tabular-nums-mono">{snap.best}</span>
            </div>
          )}
        </div>

        {/* Center Hero Lockup over open 3D ocean */}
        <div className="flex flex-col items-center text-center my-auto px-2">
          <TitleEmblem />
          <h1
            className="text-5xl sm:text-7xl font-extrabold tracking-tight text-[#f7f4eb] text-shadow-crisp leading-none"
            style={{ fontFamily: 'Changa, Cairo, sans-serif' }}
          >
            حرب <span className="text-[#f2a900]">البحار</span>
          </h1>
          <p className="mt-2.5 text-sm sm:text-base font-semibold text-[#dce4ea] text-shadow-crisp max-w-md">
            معركة بحرية تكتيكية · اجمع صناديق الإمداد وجاوب صح لتتسلح وتسيطر على المنطقة الآمنة
          </p>

          {/* Compact stage quick-select */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
            {LEVELS.map((lvl, idx) => {
              const active = snap.stage === idx;
              return (
                <button
                  key={lvl.name}
                  type="button"
                  onClick={() => onSelectStage(idx)}
                  onMouseEnter={onHover}
                  className={`tactical-cut-sm px-3 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                    active
                      ? 'bg-[#f2a900] text-[#0b1116] shadow-[0_0_16px_rgba(242,169,0,0.45)]'
                      : 'tactical-btn-ghost text-[#dfe6ea]'
                  }`}
                >
                  {idx + 1}. {lvl.name}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onStartBriefing}
            onMouseEnter={onHover}
            className="tactical-btn-primary tactical-cut mt-6 flex items-center justify-center gap-2.5 px-12 py-3.5 text-lg sm:text-xl font-extrabold cursor-pointer min-w-[240px]"
            style={{ fontFamily: 'Changa, Cairo, sans-serif' }}
          >
            <Play className="h-5 w-5 fill-current" />
            <span>ابدأ المعركة</span>
          </button>
        </div>

        {/* Single clean flat control hint line */}
        <div className="text-center text-xs sm:text-[13px] font-semibold text-[#d2dde5] text-shadow-crisp">
          WASD أو المس البحر للتحرك · إطلاق تلقائي نحو أقرب سفينة · Esc إيقاف مؤقت · M كتم الصوت
        </div>
      </div>
    );
  }

  if (snap.phase === 'briefing') {
    return (
      <div className="fixed inset-0 z-20 flex items-center justify-center p-4 title-vignette menu-scanlines">
        <div className="tactical-panel tactical-cut animate-modal-enter w-full max-w-md p-6 text-center">
          <div className="text-xs font-bold tracking-widest text-[#f2a900] mb-1">
            مهمة قتالية · المرحلة <span className="tabular-nums-mono">{snap.stage + 1}/{snap.totalStages}</span>
          </div>
          <h2
            className="text-3xl font-extrabold text-[#f7f4eb] mb-3"
            style={{ fontFamily: 'Changa, Cairo, sans-serif' }}
          >
            {snap.stageName}
          </h2>
          <p className="text-sm leading-relaxed text-[#cfd9df] mb-4">{snap.stageTip}</p>

          <div className="flex items-center justify-center gap-5 py-3 mb-5 border-y border-white/10 text-xs font-bold">
            <div>
              <div className="text-white/55">الأعداء</div>
              <div className="tabular-nums-mono text-base text-[#ff6f59]">
                {snap.stage === snap.totalStages - 1 ? `${3 + snap.stage} + قائد` : 3 + snap.stage}
              </div>
            </div>
            <div className="h-7 w-px bg-white/15" />
            <div>
              <div className="text-white/55">الصناديق</div>
              <div className="tabular-nums-mono text-base text-[#f7c948]">12</div>
            </div>
            <div className="h-7 w-px bg-white/15" />
            <div>
              <div className="text-white/55">ذخيرة البداية</div>
              <div className="tabular-nums-mono text-base text-[#45e69a]">10</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartStage}
            onMouseEnter={onHover}
            className="tactical-btn-primary tactical-cut w-full py-3.5 text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            style={{ fontFamily: 'Changa, Cairo, sans-serif' }}
          >
            <Play className="h-5 w-5 fill-current" />
            <span>انطلاق للمعركة</span>
          </button>

          <button
            type="button"
            onClick={onBackToTitle}
            onMouseEnter={onHover}
            className="tactical-btn-ghost tactical-cut-sm mt-2.5 w-full py-2.5 text-sm font-bold cursor-pointer"
          >
            العودة للقائمة الرئيسية
          </button>
        </div>
      </div>
    );
  }

  if (snap.phase === 'quiz' && snap.quiz) {
    const q = snap.quiz;
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(5, 10, 16, 0.78)' }}>
        <div className="tactical-panel tactical-cut animate-modal-enter w-full max-w-lg p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs font-bold mb-3">
            <span className="text-[#f2a900]">صندوق إمداد · سؤال تكتيكي</span>
            <span className="text-white/60 tabular-nums-mono">متبقي {snap.cratesLeft}</span>
          </div>

          <h3 className="text-xl sm:text-2xl font-extrabold text-[#f7f4eb] leading-snug mb-5">
            {q.question}؟
          </h3>

          {!q.answered ? (
            <div className="flex flex-col gap-2.5">
              {q.options.map((opt, idx) => (
                <button
                  key={`${opt}-${idx}`}
                  type="button"
                  onClick={() => onAnswer(opt)}
                  onMouseEnter={onHover}
                  className="tactical-btn-ghost tactical-cut-sm flex items-center justify-between px-4 py-3.5 min-h-[52px] text-right text-base sm:text-lg font-extrabold cursor-pointer"
                >
                  <span className="tabular-nums-mono tracking-wide">{opt}</span>
                  <span className="tabular-nums-mono text-xs px-2 py-0.5 border border-white/20 text-[#f2a900]">
                    {idx + 1}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="text-center">
              <div
                className={`p-4 mb-4 border tactical-cut-sm ${
                  q.wasCorrect
                    ? 'border-[#35d07f]/70 bg-[#123828]/85 text-[#9effc8]'
                    : 'border-[#e54832]/75 bg-[#3d1715]/85 text-[#ffb6ac]'
                }`}
              >
                <div className="flex items-center justify-center gap-2 text-xl font-extrabold mb-1.5">
                  {q.wasCorrect ? (
                    <>
                      <CheckCircle2 className="h-6 w-6 text-[#35d07f]" />
                      <span>إجابة صحيحة! +12 ذخيرة · +15 صحة</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-6 w-6 text-[#ff5a43]" />
                      <span>إجابة غير صحيحة</span>
                    </>
                  )}
                </div>
                <div className="text-sm text-white/90">
                  الإجابة الصحيحة:{' '}
                  <strong className="tabular-nums-mono text-base text-[#ffe478]">{q.correct}</strong>
                </div>
              </div>

              <button
                type="button"
                onClick={onCloseQuiz}
                onMouseEnter={onHover}
                className="tactical-btn-primary tactical-cut w-full py-3.5 text-lg font-extrabold cursor-pointer"
                style={{ fontFamily: 'Changa, Cairo, sans-serif' }}
              >
                ارجع للمعركة
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (snap.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(5, 10, 16, 0.78)' }}>
        <div className="tactical-panel tactical-cut animate-modal-enter w-full max-w-sm p-6 text-center">
          <h2
            className="text-3xl font-extrabold text-[#f7f4eb] mb-5"
            style={{ fontFamily: 'Changa, Cairo, sans-serif' }}
          >
            إيقاف مؤقت
          </h2>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              onMouseEnter={onHover}
              className="tactical-btn-primary tactical-cut w-full py-3 text-base font-extrabold cursor-pointer"
            >
              استكمال المعركة
            </button>
            <button
              type="button"
              onClick={onRetryStage}
              onMouseEnter={onHover}
              className="tactical-btn-ghost tactical-cut-sm w-full py-2.5 text-sm font-bold cursor-pointer"
            >
              إعادة المرحلة
            </button>
            <button
              type="button"
              onClick={onBackToTitle}
              onMouseEnter={onHover}
              className="tactical-btn-ghost tactical-cut-sm w-full py-2.5 text-sm font-bold cursor-pointer"
            >
              القائمة الرئيسية
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (snap.phase === 'gameOver' || snap.phase === 'stageVictory' || snap.phase === 'campaignVictory') {
    const isWin = snap.phase !== 'gameOver';
    const isFinal = snap.phase === 'campaignVictory';

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(5, 10, 16, 0.84)' }}>
        <div className="tactical-panel tactical-cut animate-modal-enter w-full max-w-md p-6 text-center">
          <div className="flex justify-center mb-2">
            {isWin ? (
              <Award className="h-11 w-11 text-[#f2a900]" />
            ) : (
              <ShieldAlert className="h-11 w-11 text-[#e54832]" />
            )}
          </div>
          <h2
            className="text-3xl sm:text-4xl font-extrabold mb-1"
            style={{
              fontFamily: 'Changa, Cairo, sans-serif',
              color: isWin ? '#ffe478' : '#ff6f59',
            }}
          >
            {isFinal ? 'مبروك! كسبت حرب البحار' : isWin ? 'تم تطهير المرحلة!' : 'سفينتك غرقت!'}
          </h2>
          <p className="text-sm text-[#cbd5dc] mb-5">
            {snap.stageName} · المرحلة {snap.stage + 1}/{snap.totalStages}
          </p>

          <div className="grid grid-cols-2 gap-2.5 mb-5 text-sm">
            <div className="p-2.5 border border-white/10" style={{ backgroundColor: 'rgba(8,14,20,0.75)' }}>
              <div className="text-xs text-white/55">النقاط</div>
              <div className="tabular-nums-mono text-xl font-extrabold text-[#45e69a]">{snap.score}</div>
            </div>
            <div className="p-2.5 border border-white/10" style={{ backgroundColor: 'rgba(8,14,20,0.75)' }}>
              <div className="text-xs text-white/55">أعلى نتيجة</div>
              <div className="tabular-nums-mono text-xl font-extrabold text-[#f7c948]">{snap.best}</div>
            </div>
            <div className="p-2.5 border border-white/10" style={{ backgroundColor: 'rgba(8,14,20,0.75)' }}>
              <div className="text-xs text-white/55">السفن المغرقة</div>
              <div className="tabular-nums-mono text-lg font-extrabold text-[#ff7b54]">{snap.kills}</div>
            </div>
            <div className="p-2.5 border border-white/10" style={{ backgroundColor: 'rgba(8,14,20,0.75)' }}>
              <div className="text-xs text-white/55">دقة الإجابات</div>
              <div className="tabular-nums-mono text-lg font-extrabold text-[#87d9ff]">{accuracy}%</div>
            </div>
          </div>

          {snap.phase === 'stageVictory' && (
            <button
              type="button"
              onClick={onNextStage}
              onMouseEnter={onHover}
              className="tactical-btn-primary tactical-cut w-full py-3.5 text-lg font-extrabold cursor-pointer"
              style={{ fontFamily: 'Changa, Cairo, sans-serif' }}
            >
              المرحلة التالية
            </button>
          )}
          {snap.phase === 'gameOver' && (
            <button
              type="button"
              onClick={onRetryStage}
              onMouseEnter={onHover}
              className="tactical-btn-primary tactical-cut w-full py-3.5 text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              style={{ fontFamily: 'Changa, Cairo, sans-serif' }}
            >
              <RotateCcw className="h-5 w-5" />
              <span>حاول تاني</span>
            </button>
          )}
          {isFinal && (
            <button
              type="button"
              onClick={onRestartCampaign}
              onMouseEnter={onHover}
              className="tactical-btn-primary tactical-cut w-full py-3.5 text-lg font-extrabold cursor-pointer"
              style={{ fontFamily: 'Changa, Cairo, sans-serif' }}
            >
              العب من الأول
            </button>
          )}

          <button
            type="button"
            onClick={onBackToTitle}
            onMouseEnter={onHover}
            className="tactical-btn-ghost tactical-cut-sm mt-2.5 w-full py-2.5 text-sm font-bold cursor-pointer"
          >
            القائمة الرئيسية
          </button>
        </div>
      </div>
    );
  }

  return null;
};
