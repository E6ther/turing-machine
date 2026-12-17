import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { isCode } from "../core/machine";
import { gamePath, isPuzzleHash, normalizeHash } from "../core/puzzleLink";
import { SaveConfirmDialog } from "../components/SaveConfirmDialog";
import { prepareGame, useGameStore } from "../store/gameStore";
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
  return <PuzzleEntry key={key} hash={requested} />;
}

function PuzzleEntry({ hash }: { hash: string }) {
  const navigate = useNavigate();
  const playing = useGameStore(s => s.phase === "playing" && s.hash === hash);
  const [entry] = useState(() => {
    try {
      return prepareGame(hash);
    } catch (error) {
      return { error: error instanceof Error ? error.message : "请检查分享链接中的题号。" };
    }
  });

  useEffect(() => {
    if (!("error" in entry) && !entry.needsConfirmation) entry.open();
  }, [entry]);

  if (playing) return <Game />;
  if (!("error" in entry)) {
    if (!entry.needsConfirmation) return null;
    return (
      <main className="home">
        <SaveConfirmDialog reason="limit" hash={entry.replacedHash} onConfirm={entry.confirm}
          onCancel={() => navigate("/", { replace: true })} />
      </main>
    );
  }
  return (
    <main className="home">
      <section className="puzzle-entry" aria-live="polite">
        <h2>无法打开题目</h2>
        <p>{entry.error}</p>
        <div className="home-actions">
          <Link replace to="/">返回首页</Link>
        </div>
      </section>
    </main>
  );
}
