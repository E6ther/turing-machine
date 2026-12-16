import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import decoder from "../assets/decoder.svg";
import { challengeDate, challengeDay, dailyHash, dailyHashForDate, dailyProgress, nextChallengeAt, parseDailyHash } from "../core/daily";
import { DIFFICULTIES, MODES } from "../core/constants";
import { gamePath, normalizeHash, parseLocalHash } from "../core/puzzleLink";
import { unfinishedGames, useGameStore } from "../store/gameStore";
import { GameDialog } from "../components/GameDialog";
import "./Home.css";

function today() {
  const day = challengeDay();
  return { day, ...dailyProgress(day) };
}

function ContinueGame() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const games = unfinishedGames(useGameStore());

  return (
    <>
      <button className="continue-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 5h14a2 2 0 0 1 2 2v13H3V7a2 2 0 0 1 2-2Z" />
          <path d="M9 2h6M10 10l5 3-5 3Z" fill="currentColor" />
        </svg>
        继续游戏
      </button>
      {open && (
        <GameDialog label="继续游戏" onDismiss={() => setOpen(false)}>
          <section className="resume-list">
            <h2>继续游戏</h2>
            <p>{games.length ? "按最近游玩时间排序" : "暂无未完成的游戏"}</p>
            {games.map(game => {
              const hash = normalizeHash(game.hash);
              const day = parseDailyHash(hash);
              const source = day !== null ? "每日挑战" : parseLocalHash(hash) ? "本地" : "官方";
              return (
                <button key={hash} onClick={() => navigate(gamePath(hash), { replace: true })}>
                  <span className="resume-title">
                    <b>{source}</b>
                    {day !== null ? challengeDate(day) : "#" + hash}
                  </span>
                  <span>{MODES[game.mode]} · {DIFFICULTIES[game.difficulty]} · {game.lawIds.length} 个验证器</span>
                  <strong>第 {game.currentRound} 轮 · 已问 {game.records.length} 次</strong>
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m9 5 7 7-7 7" />
                  </svg>
                </button>
              );
            })}
          </section>
        </GameDialog>
      )}
    </>
  );
}

function DailyChallenge() {
  const navigate = useNavigate();
  const [{ day, solved, streak }, setToday] = useState(today);
  const [archive, setArchive] = useState(false);
  const date = challengeDate(day);

  useEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const current = today();
      setToday(current);
      timer = window.setTimeout(refresh, nextChallengeAt(current.day) - Date.now());
    }
    // 手机挂起或浏览器恢复页面时，计时器可能没有在切日时触发。
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  function play(hash: string) {
    navigate(gamePath(hash), { replace: true });
  }

  return (
    <>
      <button className="daily-button" onClick={() => play(dailyHash(challengeDay()))}>
        <time className="daily-calendar" dateTime={date}>
          <span>{Number(date.slice(5, 7))} 月</span>{date.slice(8)}
        </time>
        <span className="daily-text">
          <span>每日挑战{solved && <b>已完成</b>}</span>
          <small>标准 · 6 个验证器{streak > 0 && ` · 连续 ${streak} 天`}</small>
        </span>
      </button>
      <button className="archive-button" onClick={() => setArchive(true)} aria-haspopup="dialog">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 11a9 9 0 1 1 2.7 7.5M3 5v6h6M12 7v5l3 2" />
        </svg>
        往期挑战
      </button>
      {archive && (
        <GameDialog label="往期挑战" onDismiss={() => setArchive(false)}>
          <form className="daily-form" onSubmit={event => {
            event.preventDefault();
            const selected = new FormData(event.currentTarget).get("date") as string;
            play(dailyHashForDate(selected));
          }}>
            <label htmlFor="daily-date">往期挑战</label>
            <input id="daily-date" type="date" name="date" required min="1970-01-01"
              max={challengeDate(day - 1)} defaultValue={challengeDate(day - 1)} />
            <button>开始挑战</button>
          </form>
        </GameDialog>
      )}
    </>
  );
}

function FooterLink({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 13 13 3M4 3h9v9" />
      </svg>
    </a>
  );
}

export function Home() {
  const navigate = useNavigate();

  return (
    <div className="home">
      <main className="home-menu">
        <img className="home-decoder" src={decoder} width="440" height="276" alt="" />
        <h1>Turing Machine</h1>
        <p className="home-intro">向验证器提问，找出唯一的三位密码</p>
        <div className="home-actions">
          <button onClick={() => navigate("/setup")}>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
              <path d="M5 4.8a2 2 0 0 1 3-1.73l12.45 7.2a2 2 0 0 1 0 3.46L8 20.93a2 2 0 0 1-3-1.73z" />
            </svg>
            开始新游戏
          </button>
          <ContinueGame />
          <DailyChallenge />
          <a href={`${import.meta.env.BASE_URL}rules_CNS.pdf`} target="_blank" rel="noopener noreferrer">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <path d="M12 6Q8 3 2 4.5v14Q8 17 12 20q4-3 10-1.5v-14Q16 3 12 6v14" />
            </svg>
            规则说明
          </a>
        </div>
      </main>
      <footer>
        <FooterLink href="https://turingmachine.info/">Turing Machine 官网</FooterLink>
        <span> · 及 · </span>
        <FooterLink href="https://github.com/E6ther">GitHub</FooterLink>
      </footer>
    </div>
  );
}
