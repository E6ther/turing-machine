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
  const selectVerifier = useGameStore(s => s.selectVerifier);
  const clearState = useGameStore(s => s.clearState);
  const submitFinalAnswer = useGameStore(s => s.submitFinalAnswer);

  const [notes, setNotes] = useState<"history" | "marks" | null>(null);
  const [leaving, setLeaving] = useState(false);
  const finalView = phase === "solved" ? "correct" : "answer-revealed";
  const [submitView, setSubmitView] = useState<SubmitView | null>(
    finishedAttempt ? finalView : null
  );
  const [submitCode, setSubmitCode] = useState<Code>(finishedAttempt ?? [1, 1, 1]);

  if (!problem) return <Navigate to="/" replace />;

  const { hash, mode, difficulty, verifiers } = problem;
  const day = parseDailyHash(hash);
  const round = records.filter(record => record.round === currentRound);
  const results = verifiers.map((_, i) => round.find(record => record.cardIndex === i)?.result);
  const playing = phase === "playing";
  const canSelect = playing && gamePhase === "verifier-select" && round.length < 3;
  const history = <TestHistory records={records} totalCards={verifiers.length} />;

  function goHome() {
    navigate("/", { replace: true });
  }

  function showResult(view: "correct" | "answer-revealed") {
    if (view === "correct" && day !== null) completeDaily(day);
    useGameStore.setState({ phase: view === "correct" ? "solved" : "failed", selectedVerifierIndex: null });
    // 仅当前历史条目恢复结算，分享链接本身不含答案或进度。
    navigate(gamePath(hash), { replace: true, state: { finishedHash: hash, attempt: submitCode } });
  }

  return (
    <div className="game">
      <header className="game-header">
        <button className="home-key" onClick={playing ? () => setLeaving(true) : goHome}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
          首页
        </button>
        <h1><ShareButton hash={hash} showNumber /></h1>
        <ShareButton hash={hash} />
        <div className="game-info">
          <span className="game-mode">{day === null ? MODES[mode] : "每日挑战"}</span>
          <span>{DIFFICULTIES[difficulty]}</span>
          <span>{verifiers.length} 个验证器</span>
          <span className="round-stats">第 <b>{currentRound}</b> 轮 · 已问 <b>{records.length}</b> 次</span>
        </div>
      </header>

      <main className="game-board">
        <aside className="side-history">{history}</aside>
        <div className="play-area">
          <VerifierPanel
            displayOrder={displayOrder} results={results} selected={playing ? selected : null}
            canSelect={canSelect} onSelect={selectVerifier}
          />
          <div className="notes-tools">
            <button onClick={() => setNotes("history")}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2" /></svg>
              历史记录
            </button>
            <button onClick={() => setNotes("marks")}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 13-13 4 4-13 13-5 1zM14 6l4 4M4 16l4 4"/></svg>
              数字标记
            </button>
          </div>
          {playing ? (
            <GameControls
              results={results}
              questionCount={round.length}
              onSubmitAnswer={() => {
                setSubmitCode(useGameStore.getState().proposal);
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

      {leaving && (
        <GameDialog label="放弃本局" onDismiss={() => setLeaving(false)}>
          <section className="answer-sheet paper">
            <h2>放弃本局并返回首页？</h2>
            <p>返回首页会清除本局的提问记录和数字标记。</p>
            <div className="answer-actions">
              <button className="key primary" onClick={() => setLeaving(false)}>继续游戏</button>
              <button className="key" onClick={() => {
                clearState();
                goHome();
              }}>放弃并返回</button>
            </div>
          </section>
        </GameDialog>
      )}

      {notes && (
        <GameDialog label={notes === "history" ? "历史记录" : "数字标记"} onDismiss={() => setNotes(null)}>
          {notes === "history" ? history : <MarkersBox />}
        </GameDialog>
      )}

      {playing && submitView === "input" && (
        <GameDialog label="提交最终答案" onDismiss={() => setSubmitView(null)}>
          <section className="answer-sheet paper">
            <h2>提交最终答案</h2>
            <div className="answer-share"><ShareButton hash={hash} showNumber /><ShareButton hash={hash} /></div>
            <CodeInput value={submitCode} onChange={setSubmitCode} />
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
          label={submitView === "incorrect" ? "密码错误" : "本局结算"}
          onDismiss={() => setSubmitView(null)}
        >
          <ResultPanel
            view={submitView}
            problem={problem}
            records={records}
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
