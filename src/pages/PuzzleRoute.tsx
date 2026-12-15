import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { fetchProblemByHash } from "../core/apiScraper";
import { resolveProblem } from "../core/machine";
import { gamePath, isPuzzleHash, normalizeHash } from "../core/puzzleLink";
import { useGameStore } from "../store/gameStore";
import { Game } from "./Game";
import { Home } from "./Home";

export function PuzzleRoute() {
  const { pathname, search, key } = useLocation();
  const active = useGameStore(s => s.phase === "playing" ? s.problem : null);
  const requested = new URLSearchParams(search).get("h") ?? active?.hash;

  if (requested === undefined) {
    return pathname === "/" ? <Home /> : <Navigate to="/" replace />;
  }

  const hash = normalizeHash(requested);
  const path = gamePath(hash);
  if (isPuzzleHash(hash) && pathname + search !== path) {
    return <Navigate to={path} replace />;
  }

  // 只在进入链接时决定是否续局，当前对局结算时不能重新触发加载。
  return <PuzzleEntry key={key} hash={hash} activeHash={active?.hash} />;
}

type Step = "invalid" | "confirm" | "loading" | "error" | "play";

function PuzzleEntry({ hash, activeHash }: { hash: string; activeHash?: string }) {
  const [step, setStep] = useState<Step>(() => {
    if (!isPuzzleHash(hash)) return "invalid";
    if (!activeHash) return "loading";
    return normalizeHash(activeHash) === hash ? "play" : "confirm";
  });

  useEffect(() => {
    if (step !== "loading") return;
    const controller = new AbortController();
    const { signal } = controller;
    fetchProblemByHash(hash, signal)
      .then(resolveProblem)
      .then(problem => {
        if (signal.aborted) return;
        useGameStore.getState().setProblem(problem);
        setStep("play");
      })
      .catch(() => {
        if (!signal.aborted) setStep("error");
      });
    return () => controller.abort();
  }, [step, hash]);

  if (step === "play") return <Game />;

  const messages = {
    invalid: ["题号格式不正确", "请检查分享链接中的题号。"],
    confirm: [`切换到 #${hash}？`, `你还没完成 #${activeHash?.trim()}。新题加载成功后，将替换当前进度。`],
    loading: ["正在获取题目…", `#${hash}`],
    error: ["暂时无法打开这道题", `请检查题号 #${hash} 和网络连接。`],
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
          <Link replace to={activeHash ? gamePath(activeHash) : "/"}>
            {activeHash ? "继续原来的游戏" : "返回首页"}
          </Link>
        </div>
      </section>
    </main>
  );
}
