import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import type { Code } from "../core/types";
import { MODES, DIFFICULTIES } from "../core/constants";
import { completeDaily, parseDailyHash } from "../core/daily";
import { gamePath } from "../core/puzzleLink";
import { useGameStore } from "../store/gameStore";
import { CodeInput } from "../components/CodeInput";
import { ResultPanel, type ResultProps } from "../components/ResultPanel";
import { VerifierPanel } from "../components/VerifierPanel";
import { GameControls } from "../components/GameControls";
import { GameDialog } from "../components/GameDialog";
import { TestHistory } from "../components/TestHistory";
import { MarkersBox } from "../components/MarkersBox";
import { NotesTools } from "../components/NotesTools";
import { ShareButton } from "../components/ShareButton";
import "./Game.css";

type SubmitView = "input" | ResultProps["view"];

export function Game({ finishedAttempt }: { finishedAttempt?: Code }) {
  const navigate = useNavigate();
  const problem = useGameStore(s => s.problem);
  const displayOrder = useGameStore(s => s.displayOrder);
  const records = useGameStore(s => s.records);
  const phase = useGameStore(s => s.phase);
  const gamePhase = useGameStore(s => s.gamePhase);
  const selected = useGameStore(s => s.selectedVerifierIndex);
  const currentRound = useGameStore(s => s.currentRound);
  const penaltyRounds = useGameStore(s => s.penaltyRounds);
  const penaltyRoundNumbers = useGameStore(s => s.penaltyRoundNumbers);
  const selectVerifier = useGameStore(s => s.selectVerifier);
  const submitFinalAnswer = useGameStore(s => s.submitFinalAnswer);

  const [notes, setNotes] = useState<"history" | "marks" | null>(null);
  const finalView = phase === "solved" ? "correct" : "answer-revealed";
  const [submitView, setSubmitView] = useState<SubmitView | null>(
    finishedAttempt ? finalView : null
  );
  const [submitCode, setSubmitCode] = useState<Code>(finishedAttempt ?? [1, 1, 1]);

  if (!problem) return <Navigate to="/" replace />;

  const { hash, mode, difficulty, verifiers } = problem;
  const daily = parseDailyHash(hash) !== null;
  const round = records.filter(record => record.round === currentRound);
  const results = verifiers.map((_, i) => round.find(record => record.cardIndex === i)?.result);
  const playing = phase === "playing";
  const canSelect = playing && gamePhase === "verifier-select" && round.length < 3;
  const history = <TestHistory records={records} totalCards={verifiers.length} currentRound={currentRound}
    penaltyRoundNumbers={penaltyRoundNumbers} />;

  function goHome() {
    navigate("/", { replace: true });
  }

  function showResult(view: "correct" | "answer-revealed") {
    if (view === "correct" && daily) completeDaily(hash);
    useGameStore.setState({ phase: view === "correct" ? "solved" : "failed", selectedVerifierIndex: null });
    // 仅当前历史条目恢复结算，分享链接本身不含答案或进度。
    navigate(gamePath(hash), { replace: true, state: { finishedHash: hash, attempt: submitCode } });
  }

  return (
    <div className="game">
      <header className="game-header">
        <button className="home-key" onClick={goHome}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
          首页
        </button>
        <h1><ShareButton hash={hash} showNumber /></h1>
        <ShareButton hash={hash} />
        <div className="game-info">
          <span className="game-mode">{daily ? "每日挑战" : MODES[mode]}</span>
          <span>{DIFFICULTIES[difficulty]}</span>
          <span>{verifiers.length} 个验证器</span>
          <span className="round-stats">
            第 <b>{currentRound}</b> 轮 · 已问 <b>{records.length}</b> 次
            {penaltyRounds > 0 && <span className="round-penalty"> · 已罚 {penaltyRounds} 轮</span>}
          </span>
        </div>
      </header>

      <main className="game-board">
        <aside className="side-history">{history}</aside>
        <div className="play-area">
          <VerifierPanel
            displayOrder={displayOrder} hiddenMapping={mode === 2} results={results} selected={playing ? selected : null}
            canSelect={canSelect} onSelect={selectVerifier}
          />
          <NotesTools onOpen={setNotes} />
          {playing ? (
            <GameControls
              results={results}
              questionCount={round.length}
              onSubmitAnswer={() => {
                const { lastAttempt, proposal } = useGameStore.getState();
                setSubmitCode(lastAttempt ?? proposal);
                setSubmitView("input");
              }}
            />
          ) : (
            <section className="console-panel review-panel" aria-label="复盘">
              <strong>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="5" y="10" width="14" height="11" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2" />
                </svg>
                本局已结束
              </strong>
              <div className="answer-actions">
                <button className="key primary" onClick={() => setSubmitView(finalView)}>查看结算</button>
                <button className="key" onClick={goHome}>回到首页</button>
              </div>
            </section>
          )}
        </div>
        <aside className="side-marks"><MarkersBox /></aside>
      </main>

      {notes && (
        <GameDialog label={notes === "history" ? "历史记录" : "数字标记"} onDismiss={() => setNotes(null)}>
          {notes === "history" ? history : <MarkersBox />}
        </GameDialog>
      )}

      {playing && submitView === "input" && (
        <GameDialog label="提交答案" onDismiss={() => setSubmitView(null)}>
          <section className="answer-sheet paper">
            <h2>提交答案</h2>
            <ShareButton hash={hash} showNumber />
            <CodeInput value={submitCode} onChange={setSubmitCode} />
            <p className="submit-warning">答错将结束本轮，额外增加 1 轮惩罚。</p>
            <div className="answer-actions">
              <button className="key" onClick={() => setSubmitView(null)}>取消</button>
              <button className="key primary" onClick={() => {
                if (submitFinalAnswer(submitCode)) showResult("correct");
                else setSubmitView("incorrect");
              }}>
                提交
              </button>
            </div>
          </section>
        </GameDialog>
      )}

      {submitView && submitView !== "input" && (
        <GameDialog
          key={submitView}
          label={submitView === "incorrect" ? "回答有误" : "本局结算"}
          onDismiss={() => setSubmitView(null)}
        >
          <ResultPanel
            view={submitView}
            problem={problem}
            records={records}
            penaltyRounds={penaltyRounds}
            penaltyRoundNumbers={penaltyRoundNumbers}
            attempt={submitCode}
            onContinue={() => setSubmitView(null)}
            onReveal={() => showResult("answer-revealed")}
            onHome={goHome}
          />
        </GameDialog>
      )}
    </div>
  );
}
