import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  Gamepad2,
  Heart,
  HelpCircle,
  Plus,
  Target,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type {
  LiveGoalState,
  LiveMiniGameState,
  LivePollState,
} from '../types/nexora';
import type { LiveGameAnswerResult } from '../hooks/useLiveSocket';
import { LIVE_GOAL_PRESETS, QUIZ_BANK, type QuizQuestionDef } from '../data/livePresets';
import { formatUsdAmount } from '../data/countriesAndPayments';

export function LiveGoalBar({
  goal,
  totalGiftUsd,
}: {
  goal: LiveGoalState;
  totalGiftUsd: number;
}) {
  const pct = Math.min(100, Math.max(0, (totalGiftUsd / Math.max(1, goal.targetUsd)) * 100));
  const reached = totalGiftUsd >= goal.targetUsd;
  return (
    <div className="px-3 py-1.5 rounded-2xl bg-black/45 backdrop-blur-md border border-white/10 space-y-1 max-w-[230px]">
      <div className="flex items-center justify-between gap-2 text-[10.5px]">
        <span className="inline-flex items-center gap-1 font-semibold text-white truncate">
          <Target className={`w-3 h-3 shrink-0 ${reached ? 'text-emerald-400' : 'text-[#25F4EE]'}`} />
          <span className="truncate">{goal.label}</span>
        </span>
        <span className="font-mono-num tabular-nums text-white/80 shrink-0">
          {formatUsdAmount(totalGiftUsd)} / {formatUsdAmount(goal.targetUsd)}
        </span>
      </div>
      <div className="h-1 rounded-full bg-white/15 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            reached
              ? 'bg-emerald-400'
              : 'bg-gradient-to-r from-[#20D5EC] to-[#FE2C55]'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function LivePollCard({
  poll,
  isHost,
  hasVotedId,
  onVote,
  onClosePoll,
}: {
  poll: LivePollState;
  isHost: boolean;
  hasVotedId: string | null;
  onVote: (optionId: string) => void;
  onClosePoll: () => void;
}) {
  const showResults = poll.closed || Boolean(hasVotedId) || isHost;
  return (
    <div className="rounded-2xl bg-neutral-950/88 backdrop-blur-xl border border-white/15 p-3 space-y-2 shadow-2xl max-w-[280px]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#25F4EE] uppercase tracking-wider">
            <BarChart3 className="w-3 h-3" />
            <span>{poll.closed ? 'Sondage terminé' : 'Sondage en direct'}</span>
          </div>
          <p className="text-xs font-bold text-white leading-snug mt-0.5">{poll.question}</p>
        </div>
        {isHost && !poll.closed && (
          <button
            type="button"
            onClick={onClosePoll}
            className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-white shrink-0 cursor-pointer"
          >
            Clore
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const pct = poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
          const isMine = hasVotedId === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={poll.closed || Boolean(hasVotedId) || isHost}
              onClick={() => onVote(opt.id)}
              className={`relative w-full h-8 px-2.5 rounded-lg overflow-hidden text-left border flex items-center justify-between gap-2 text-[11px] font-semibold transition-colors ${
                isMine
                  ? 'border-[#25F4EE] text-white'
                  : 'border-white/12 text-white/90 hover:border-white/30'
              } ${poll.closed || hasVotedId || isHost ? 'cursor-default' : 'cursor-pointer'}`}
            >
              {showResults && (
                <span
                  className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                    isMine ? 'bg-[#20D5EC]/35' : 'bg-white/12'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              )}
              <span className="relative z-10 truncate inline-flex items-center gap-1">
                {isMine && <Check className="w-3 h-3 text-[#25F4EE] shrink-0" />}
                <span className="truncate">{opt.label}</span>
              </span>
              {showResults && (
                <span className="relative z-10 font-mono-num text-[10.5px] text-white/80 shrink-0">
                  {pct}%
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="text-[10px] text-neutral-400 font-mono-num">
        {poll.totalVotes} vote{poll.totalVotes > 1 ? 's' : ''}
      </div>
    </div>
  );
}

export function LiveGameCard({
  game,
  isHost,
  myResult,
  selectedOptionIndex,
  onAnswer,
  onTapChallenge,
  onStopGame,
}: {
  game: LiveMiniGameState;
  isHost: boolean;
  myResult: LiveGameAnswerResult | null;
  selectedOptionIndex: number | null;
  onAnswer: (idx: number) => void;
  onTapChallenge: () => void;
  onStopGame: () => void;
}) {
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    const update = () => {
      setRemainingSec(Math.max(0, Math.ceil((game.endsAt - Date.now()) / 1000)));
    };
    update();
    if (game.status !== 'active') return;
    const t = window.setInterval(update, 250);
    return () => window.clearInterval(t);
  }, [game.endsAt, game.status]);

  const activeResult = myResult?.gameId === game.id ? myResult : null;
  const isTap = game.kind === 'tap_challenge';
  const tapPct =
    isTap && game.targetTaps
      ? Math.min(100, Math.round(((game.currentTaps || 0) / Math.max(1, game.targetTaps)) * 100))
      : 0;

  return (
    <div className="rounded-2xl bg-neutral-950/92 backdrop-blur-xl border border-[#20D5EC]/35 p-3 space-y-2.5 shadow-2xl max-w-[300px]">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#25F4EE]">
            {isTap ? <Zap className="w-3 h-3" /> : <Gamepad2 className="w-3 h-3" />}
            <span>{game.title}</span>
          </div>
          {game.category && !isTap && (
            <span className="ml-1.5 text-[10px] text-neutral-400">· {game.category}</span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {game.status === 'active' ? (
            <span className="px-1.5 py-0.5 rounded bg-[#FE2C55]/20 text-[#FE2C55] text-[10px] font-bold font-mono-num">
              {remainingSec}s
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded bg-white/10 text-neutral-300 text-[10px] font-semibold">
              Terminé
            </span>
          )}
          {isHost && game.status === 'active' && (
            <button
              type="button"
              onClick={onStopGame}
              aria-label="Arrêter le jeu"
              className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {isTap ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-mono-num">
            <span className="text-white/90 font-semibold">
              {game.currentTaps || 0} / {game.targetTaps || 100} cœurs
            </span>
            <span className="text-[#25F4EE] font-bold">{tapPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FE2C55] to-[#20D5EC] transition-all duration-150"
              style={{ width: `${tapPct}%` }}
            />
          </div>
          {game.status === 'active' ? (
            <button
              type="button"
              onClick={onTapChallenge}
              className="w-full h-9 rounded-xl bg-[#FE2C55] hover:bg-[#e52349] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 active:scale-95 transition-transform cursor-pointer"
            >
              <Heart className="w-4 h-4 fill-white" />
              <span>Envoyer des cœurs (+1)</span>
            </button>
          ) : (
            <p className="text-[11px] font-semibold text-emerald-400">
              {(game.currentTaps || 0) >= (game.targetTaps || 100)
                ? 'Objectif réussi par la communauté !'
                : 'Manche terminée — merci à tous !'}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs font-bold text-white leading-snug">{game.question}</p>
          <div className="grid grid-cols-1 gap-1.5">
            {(game.options || []).map((opt, idx) => {
              const revealedIdx =
                game.status === 'ended' ? game.correctIndex : activeResult?.correctIndex;
              const isCorrect = revealedIdx !== undefined && idx === revealedIdx;
              const isWrongPicked =
                selectedOptionIndex === idx && revealedIdx !== undefined && idx !== revealedIdx;
              const isPicked = selectedOptionIndex === idx;
              return (
                <button
                  key={`${game.id}-${idx}`}
                  type="button"
                  disabled={
                    isHost || game.status !== 'active' || selectedOptionIndex !== null
                  }
                  onClick={() => onAnswer(idx)}
                  className={`w-full px-2.5 py-2 rounded-lg border text-left text-[11px] font-semibold flex items-center justify-between gap-2 transition-colors ${
                    isCorrect
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : isWrongPicked
                        ? 'bg-[#FE2C55]/25 border-[#FE2C55] text-white'
                        : isPicked
                          ? 'bg-[#20D5EC]/20 border-[#20D5EC] text-white'
                          : 'bg-white/[0.06] border-white/12 text-white/90 hover:bg-white/[0.12]'
                  } ${
                    isHost || game.status !== 'active' || selectedOptionIndex !== null
                      ? 'cursor-default'
                      : 'cursor-pointer'
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {isCorrect && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </button>
              );
            })}
          </div>
          {activeResult && (
            <p
              className={`text-[11px] font-semibold ${
                activeResult.isCorrect ? 'text-emerald-400' : 'text-[#FE2C55]'
              }`}
            >
              {activeResult.isCorrect
                ? `Bonne réponse ! +${activeResult.pointsAwarded} pts`
                : 'Mauvaise réponse — retentez à la prochaine manche !'}
            </p>
          )}
        </div>
      )}

      {/* Real Server-Authoritative Leaderboard */}
      {game.leaderboard.length > 0 && (
        <div className="pt-2 border-t border-white/10 space-y-1">
          <div className="flex items-center gap-1 text-[10px] font-bold text-amber-300 uppercase tracking-wider">
            <Trophy className="w-3 h-3" />
            <span>Classement du LIVE</span>
          </div>
          <div className="space-y-0.5">
            {game.leaderboard.slice(0, 3).map((entry, i) => (
              <div
                key={entry.handle}
                className="flex items-center justify-between text-[11px] text-white/85"
              >
                <span className="truncate max-w-[180px]">
                  <span className="font-mono-num text-neutral-400 mr-1.5">#{i + 1}</span>
                  <span className="font-semibold">{entry.name}</span>
                </span>
                <span className="font-mono-num font-bold text-[#25F4EE] shrink-0">
                  {entry.score} pts
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface LiveInteractionDrawerProps {
  roomId: string;
  currentGoal: LiveGoalState | null;
  sendRaw: (payload: Record<string, unknown>) => boolean;
  onClose: () => void;
}

export function LiveInteractionDrawer({
  roomId,
  currentGoal,
  sendRaw,
  onClose,
}: LiveInteractionDrawerProps) {
  const [tab, setTab] = useState<'quiz' | 'challenge' | 'poll' | 'goal'>('quiz');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['Oui', 'Non']);
  const [customQuizQ, setCustomQuizQ] = useState('');
  const [customQuizOpts, setCustomQuizOpts] = useState(['', '', '', '']);
  const [customCorrectIdx, setCustomCorrectIdx] = useState(0);
  const [challengeTarget, setChallengeTarget] = useState(100);
  const [challengeDuration, setChallengeDuration] = useState(30);
  const [goalUsd, setGoalUsd] = useState(currentGoal?.targetUsd || 25);
  const [goalLabel, setGoalLabel] = useState(currentGoal?.label || 'Objectif de la communauté');

  const launchPresetQuiz = (q: QuizQuestionDef) => {
    sendRaw({
      type: 'live:game-start',
      roomId,
      kind: 'quiz',
      title: 'Quiz Rapide LIVE',
      category: q.category,
      question: q.question,
      options: q.options,
      correctIndex: q.correctIndex,
      durationSec: 25,
    });
    onClose();
  };

  const launchCustomQuiz = () => {
    const cleanOpts = customQuizOpts.map((o) => o.trim()).filter(Boolean);
    if (!customQuizQ.trim() || cleanOpts.length < 2) return;
    const safeCorrect = Math.min(customCorrectIdx, cleanOpts.length - 1);
    sendRaw({
      type: 'live:game-start',
      roomId,
      kind: 'quiz',
      title: 'Quiz du créateur',
      category: 'Personnalisé',
      question: customQuizQ.trim(),
      options: cleanOpts,
      correctIndex: safeCorrect,
      durationSec: 25,
    });
    onClose();
  };

  const launchTapChallenge = () => {
    sendRaw({
      type: 'live:game-start',
      roomId,
      kind: 'tap_challenge',
      title: 'Défi Cœurs Communauté',
      targetTaps: challengeTarget,
      durationSec: challengeDuration,
    });
    onClose();
  };

  const launchPoll = () => {
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!pollQuestion.trim() || cleanOpts.length < 2) return;
    sendRaw({
      type: 'live:poll-create',
      roomId,
      question: pollQuestion.trim(),
      options: cleanOpts,
    });
    onClose();
  };

  const saveGoal = () => {
    sendRaw({
      type: 'live:goal-update',
      roomId,
      targetUsd: goalUsd,
      label: goalLabel.trim() || 'Objectif de la communauté',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl bg-neutral-950 border-t border-white/15 px-5 pt-2.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-4 max-h-[82dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto" />
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-base text-white">
              Jeux &amp; interactions LIVE
            </h3>
            <p className="text-[11px] text-neutral-400">
              Synchronisés en temps réel avec tous les spectateurs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-white/[0.06]">
          {[
            { id: 'quiz' as const, label: 'Quiz', Icon: HelpCircle },
            { id: 'challenge' as const, label: 'Défi', Icon: Zap },
            { id: 'poll' as const, label: 'Sondage', Icon: BarChart3 },
            { id: 'goal' as const, label: 'Objectif', Icon: Target },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === id ? 'bg-white text-black' : 'text-white/75 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {tab === 'quiz' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-white">Questions prêtes à lancer</p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {QUIZ_BANK.slice(0, 6).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => launchPresetQuiz(q)}
                    className="w-full p-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-left space-y-1 cursor-pointer"
                  >
                    <span className="text-[10px] font-bold text-[#25F4EE] uppercase">
                      {q.category} · 25s
                    </span>
                    <p className="text-xs font-semibold text-white leading-snug">{q.question}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 space-y-2">
              <p className="text-xs font-semibold text-white">Ou écrire votre propre question</p>
              <input
                type="text"
                value={customQuizQ}
                onChange={(e) => setCustomQuizQ(e.target.value)}
                placeholder="Votre question..."
                className="w-full h-10 px-3 rounded-xl bg-white/[0.07] border border-white/12 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#25F4EE]"
              />
              <div className="grid grid-cols-2 gap-1.5">
                {customQuizOpts.map((val, idx) => (
                  <div key={idx} className="relative flex items-center">
                    <button
                      type="button"
                      onClick={() => setCustomCorrectIdx(idx)}
                      title="Marquer comme bonne réponse"
                      className={`w-6 h-6 rounded-md mr-1.5 shrink-0 flex items-center justify-center border text-[10px] font-bold cursor-pointer ${
                        customCorrectIdx === idx
                          ? 'bg-emerald-500 border-emerald-400 text-black'
                          : 'bg-white/5 border-white/15 text-white/60'
                      }`}
                    >
                      {customCorrectIdx === idx ? <Check className="w-3 h-3" /> : idx + 1}
                    </button>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) =>
                        setCustomQuizOpts((prev) =>
                          prev.map((item, i) => (i === idx ? e.target.value : item))
                        )
                      }
                      placeholder={`Choix ${idx + 1}`}
                      className="flex-1 min-w-0 h-9 px-2.5 rounded-lg bg-white/[0.07] border border-white/12 text-xs text-white placeholder:text-neutral-500 focus:outline-none"
                    />
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={!customQuizQ.trim() || customQuizOpts.filter((o) => o.trim()).length < 2}
                onClick={launchCustomQuiz}
                className="w-full h-10 rounded-xl bg-[#20D5EC] disabled:opacity-40 text-black text-xs font-bold cursor-pointer"
              >
                Lancer mon Quiz (25s)
              </button>
            </div>
          </div>
        )}

        {tab === 'challenge' && (
          <div className="space-y-3">
            <p className="text-xs text-neutral-300 leading-relaxed">
              Lancez une course de cœurs collective. Chaque appui des spectateurs fait progresser la jauge et le classement en direct.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-neutral-400">Objectif cœurs</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[50, 100, 250, 500].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setChallengeTarget(v)}
                      className={`h-9 rounded-lg text-xs font-bold border font-mono-num cursor-pointer ${
                        challengeTarget === v
                          ? 'bg-[#FE2C55] border-[#FE2C55] text-white'
                          : 'bg-white/[0.06] border-white/12 text-white/80'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-neutral-400">Durée</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[20, 30, 45, 60].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setChallengeDuration(s)}
                      className={`h-9 rounded-lg text-xs font-bold border font-mono-num cursor-pointer ${
                        challengeDuration === s
                          ? 'bg-[#20D5EC] border-[#20D5EC] text-black'
                          : 'bg-white/[0.06] border-white/12 text-white/80'
                      }`}
                    >
                      {s}s
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={launchTapChallenge}
              className="w-full h-11 rounded-xl bg-[#FE2C55] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Zap className="w-4 h-4" />
              <span>Lancer le défi ({challengeTarget} cœurs · {challengeDuration}s)</span>
            </button>
          </div>
        )}

        {tab === 'poll' && (
          <div className="space-y-3">
            <input
              type="text"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Posez une question à votre communauté..."
              className="w-full h-10 px-3 rounded-xl bg-white/[0.07] border border-white/12 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#25F4EE]"
            />
            <div className="space-y-1.5">
              {pollOptions.map((opt, idx) => (
                <input
                  key={idx}
                  type="text"
                  value={opt}
                  onChange={(e) =>
                    setPollOptions((prev) =>
                      prev.map((item, i) => (i === idx ? e.target.value : item))
                    )
                  }
                  placeholder={`Option ${idx + 1}`}
                  className="w-full h-9 px-3 rounded-lg bg-white/[0.07] border border-white/12 text-xs text-white placeholder:text-neutral-500 focus:outline-none"
                />
              ))}
              {pollOptions.length < 4 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((prev) => [...prev, ''])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#25F4EE] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter une option</span>
                </button>
              )}
            </div>
            <button
              type="button"
              disabled={!pollQuestion.trim() || pollOptions.filter((o) => o.trim()).length < 2}
              onClick={launchPoll}
              className="w-full h-11 rounded-xl bg-white text-black disabled:opacity-40 text-sm font-bold cursor-pointer"
            >
              Publier le sondage
            </button>
          </div>
        )}

        {tab === 'goal' && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {LIVE_GOAL_PRESETS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setGoalUsd(v)}
                  className={`h-9 px-3 rounded-lg text-xs font-bold border font-mono-num cursor-pointer ${
                    goalUsd === v
                      ? 'bg-[#20D5EC] border-[#20D5EC] text-black'
                      : 'bg-white/[0.06] border-white/12 text-white/80'
                  }`}
                >
                  {v === 0 ? 'Désactiver' : `$${v}`}
                </button>
              ))}
            </div>
            {goalUsd > 0 && (
              <input
                type="text"
                value={goalLabel}
                onChange={(e) => setGoalLabel(e.target.value)}
                placeholder="Nom de l’objectif (ex : Tournoi du week-end)..."
                className="w-full h-10 px-3 rounded-xl bg-white/[0.07] border border-white/12 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#25F4EE]"
              />
            )}
            <button
              type="button"
              onClick={saveGoal}
              className="w-full h-11 rounded-xl bg-[#20D5EC] text-black text-sm font-bold cursor-pointer"
            >
              {goalUsd > 0 ? `Afficher l’objectif ($${goalUsd})` : 'Masquer l’objectif'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
