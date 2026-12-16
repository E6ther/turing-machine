import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { isCode } from "../core/machine";
import { gamePath, isPuzzleHash, normalizeHash, parseLocalHash } from "../core/puzzleLink";
import { openGame, SAVE_LIMIT, unfinishedGames, useGameStore } from "../store/gameStore";
import { Game } from "./Game";
import { Home } from "./Home";

export function PuzzleRoute() {
  const { pathname, search, key, state } = useLocation();
  const phase = useGameStore(s => s.phase);
  const problem = useGameStore(s => s.problem);
  const active = phase === "playing" ? problem : null;
  const requested = new URLSearchParams(search).get("h") ?? (pathname === "/game" ? active?.hash : undefined);

  if (requested === undefined) {
    return pathname === "/" ? <Home /> : <Navigate to="/" replace />;
  }

  const hash = normalizeHash(requested);
  const path = gamePath(hash);
  if (isPuzzleHash(hash) && pathname + search !== path) {
    return <Navigate to={path} replace />;
  }

  if ((phase === "solved" || phase === "failed") && problem &&
      state?.finishedHash === problem.hash && normalizeHash(problem.hash) === hash && isCode(state.attempt)) {
    return <Game finishedAttempt={state.attempt} />;
  }

  // 只在进入链接时决定是否续局，当前对局结算时不能重新触发加载。
  return <PuzzleEntry key={key} hash={hash} />;
}

type Step = "invalid" | "confirm" | "loading" | "error" | "play";

function PuzzleEntry({ hash }: { hash: string }) {
  const [errorMessage, setErrorMessage] = useState("");
  const [step, setStep] = useState<Step>(() => {
    if (!isPuzzleHash(hash)) return "invalid";
    const state = useGameStore.getState();
    if (state.phase === "playing" && normalizeHash(state.hash) === hash) return "play";
    const games = unfinishedGames(state);
    if (games.length === SAVE_LIMIT && !games.some(game => normalizeHash(game.hash) === hash)) {
      return "confirm";
    }
    return "loading";
  });

  useEffect(() => {
    if (step !== "loading") return;
    const controller = new AbortController();
    const { signal } = controller;
    openGame(hash, signal)
      .then(() => {
        if (signal.aborted) return;
        setStep("play");
      })
      .catch(error => {
        if (signal.aborted) return;
        setErrorMessage(error instanceof Error ? error.message : "获取题目失败，请重试。");
        setStep("error");
      });
    return () => controller.abort();
  }, [step, hash]);

  if (step === "play") return <Game />;

  const messages = {
    invalid: ["题号格式不正确", "请检查分享链接中的题号。"],
    confirm: [`开始 #${hash}？`, `已有 ${SAVE_LIMIT} 局未完成。新题加载成功后，将移除最久未玩的进度。`],
    loading: ["正在获取题目…", `#${hash}`],
    error: ["暂时无法打开这道题", errorMessage],
  };
  const [title, message] = messages[step];
  return (
    <main className="home">
      <section className="puzzle-entry" aria-live="polite">
        <h2>{title}</h2>
        <p>{message}</p>
        <div className="home-actions">
          {(step === "confirm" || step === "error") && (
            <button onClick={() => setStep("loading")}>
              {step === "confirm" ? "切换题目" : "重新获取"}
            </button>
          )}
          {step === "error" && !parseLocalHash(hash) && <Link to="/setup">去本地生成</Link>}
          <Link replace to="/">返回首页</Link>
        </div>
      </section>
    </main>
  );
}
