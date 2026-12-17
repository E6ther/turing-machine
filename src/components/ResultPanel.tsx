import { ShareButton } from "./ShareButton";
import { AnswerDetails } from "./AnswerDetails";
import { DIFFICULTIES, LETTERS, MODES } from "../core/constants";
import { challengeDate, parseDailyHash } from "../core/daily";
import { shareResult, summarizeResult } from "../core/result";
import type { Code, Problem, TestRecord } from "../core/types";
import { ColorShape } from "./ColorShape";
import "./ResultPanel.css";

type Outcome = "win" | "outpaced" | "retry" | "reveal";

const FACES = {
  win: [
    "...#.......#...",
    "..###.....###..",
    ".##.##...##.##.",
    "...............",
    "....#.....#....",
    ".....#...#.....",
    "......###......",
  ],
  outpaced: [
    "...............",
    "###############",
    ".#####...#####.",
    "..###.....###..",
    "...............",
    "......###......",
    "...............",
  ],
  retry: [
    ".#...........#.",
    "..#.........#..",
    "...#.......#...",
    "...............",
    "......###......",
    ".....#...#.....",
    "...............",
  ],
  reveal: [
    "...............",
    "..##.....#####.",
    "..##...........",
    "...............",
    "....#.....#....",
    ".....#####.....",
    "...............",
  ],
};

function MachineFace({ outcome }: { outcome: Outcome }) {
  return (
    <div className="machine-face" aria-hidden="true">
      <svg viewBox="0 0 210 100">
        <g stroke="#173c39" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M105 20V9"/>
          <circle cx="105" cy="7" r="5" fill="#ffc955"/>
          <rect x="32" y="42" width="146" height="31" rx="8" fill="var(--case)"/>
          <rect x="41" y="21" width="128" height="76" rx="17" fill="var(--ink)"/>
          <rect x="41" y="17" width="128" height="76" rx="17" fill="var(--case)"/>
          <path d="M49 31q1-7 9-7h92" stroke="#fff" opacity=".65"/>
          <rect x="52" y="28" width="106" height="54" rx="10" fill="#15343d"/>
          {outcome === "win" ? (
            <>
              <path d="M16 18q1 10 9 11-8 1-9 11-1-10-9-11 8-1 9-11Zm176 41q1 10 9 11-8 1-9 11-1-10-9-11 8-1 9-11Z" fill="#ffd05c"/>
              <path d="m173 23 6-11m3 19 13-6M17 71l6-5m-1 18 8-1"/>
            </>
          ) : (
            <path d="m14 46 8 4m-10 9 10-1m165-21 8-6m-6 17 10 1"/>
          )}
        </g>
        {FACES[outcome].map((row, y) => (
          <g key={y}>
            {[...row].map((pixel, x) => (
              <circle key={x} cx={63 + x * 6} cy={37 + y * 6} r="2.3"
                className={pixel === "#" ? "led-on" : "led-off"} />
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}

function AnswerDigits({ code }: { code: Code }) {
  return (
    <span className="confirmed-code">
      {code.map((digit, i) => <span key={i}><ColorShape index={i} size={15} />{digit}</span>)}
    </span>
  );
}

function Scorecard({ result, count }: { result: ReturnType<typeof summarizeResult>; count: number }) {
  const letters = [...LETTERS.slice(0, count)];
  return (
    <>
      <div className="score-pair">
        {[result.player, result.machine].map((score, i) => (
          <div key={i}>
            <strong>{i === 0 ? "你" : "图灵机"}</strong>
            <div><b>{score.rounds}</b> 轮 <b>{score.questions}</b> 问</div>
            {i === 0 && result.penaltyRounds > 0 && <small>含惩罚 {result.penaltyRounds} 轮</small>}
          </div>
        ))}
      </div>
      {result.rounds.length > 0 ? (
        <div className="score-grid" role="region" aria-label="逐轮验证记录" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th aria-label="轮次" />
                {letters.map(letter => <th key={letter} scope="col">{letter}</th>)}
              </tr>
            </thead>
            <tbody>
              {result.rounds.map(({round, cells, proposal}) => (
                <tr key={round} className={proposal === null ? "score-penalty" : undefined}>
                  <th scope="row">{round}</th>
                  {cells.map((value, i) => (
                    <td key={i}>
                      <span data-result={value} aria-label={value === "penalty" ? "答错惩罚" : value === null ? "未提问" : value ? "通过" : "未通过"}>
                        {typeof value === "boolean" && (value ? "✓" : "✕")}
                      </span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : result.penaltyRounds === 0 && <p>仅凭卡片上的线索，你就推理出了正确密码！</p>}
    </>
  );
}

export interface ResultProps {
  view: "correct" | "incorrect" | "answer-revealed";
  problem: Problem;
  records: TestRecord[];
  penaltyRounds: number;
  penaltyRoundNumbers: number[];
  attempt: Code;
  onContinue: () => void;
  onReveal: () => void;
  onHome: () => void;
}

export function ResultPanel({ view, problem, records, penaltyRounds, penaltyRoundNumbers, attempt, onContinue, onReveal, onHome }: ResultProps) {
  const result = summarizeResult(problem, records, penaltyRounds, penaltyRoundNumbers);
  const day = parseDailyHash(problem.hash);
  const correct = view === "correct";
  const retry = view === "incorrect";
  const outcome = correct ? (result.won ? "win" : "outpaced") : (retry ? "retry" : "reveal");
  const titles = {
    win: "你打败了图灵机！",
    outpaced: "这次图灵机赢了！",
    retry: "回答有误，再推理一下吧",
    reveal: "答案揭晓",
  };

  return (
    <section className="result-panel" data-outcome={outcome}>
      <header>
        <MachineFace outcome={outcome} />
        <h2>{titles[outcome]}</h2>
        {correct && <p>{result.comparison}</p>}
        {retry && <p>本次答错，额外增加 1 轮。继续推理将进入新一轮。</p>}
      </header>
      <div className="result-body">
        <div>
          <div className="result-id">
            <ShareButton hash={problem.hash} showNumber
              label={day === null ? undefined : `每日挑战 · ${challengeDate(day)}`} />
          </div>
          {day !== null && (
            <p>{MODES[problem.mode]} · {DIFFICULTIES[problem.difficulty]} · {problem.verifiers.length} 个验证器</p>
          )}
        </div>
        {correct ? (
          <Scorecard result={result} count={problem.verifiers.length} />
        ) : retry ? (
          <div className="answer-compare">
            <p>你的答案 <AnswerDigits code={attempt} /></p>
          </div>
        ) : (
          <div className="revealed-codes">
            <div>你的答案<AnswerDigits code={attempt} /></div>
            <div>正确密码<AnswerDigits code={problem.secretCode} /></div>
          </div>
        )}
        {!retry && <AnswerDetails problem={problem} initiallyOpen={view === "answer-revealed"} />}
        {retry && <p className="reveal-note">查看答案将结束本局。</p>}
        <div className="answer-actions">
          {retry ? (
            <>
              <button className="key primary" onClick={onContinue}>继续推理</button>
              <button className="key" onClick={onReveal}>查看答案</button>
            </>
          ) : (
            <>
              <button className={correct ? "key" : "key primary"} onClick={onHome}>回到首页</button>
              {correct && <ShareButton score={shareResult(problem, result)} />}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
