import { useState } from "react";
import { LETTERS, SHAPE_NAMES } from "../core/constants";
import { localProblem } from "../core/localPuzzle";
import { nextMarkers, type Markers } from "../core/markers";
import type { Code, TestRecord } from "../core/types";
import { CodeInput } from "./CodeInput";
import { ColorShape } from "./ColorShape";
import { GameConsole } from "./GameControls";
import { GameDialog } from "./GameDialog";
import { MarkerBoard } from "./MarkersBox";
import { NotesTools } from "./NotesTools";
import { TestHistory } from "./TestHistory";
import { VerifierPanel } from "./VerifierPanel";

function symbol(index: number) {
  return (
    <span className="rule-symbol" role="img" aria-label={SHAPE_NAMES[index]}>
      <ColorShape index={index} size={14} />
    </span>
  );
}

const triangle = symbol(0);
const square = symbol(1);
const circle = symbol(2);

const targets: Code[] = [[5, 3, 5], [2, 5, 4]];
const questions = [
  {
    topic: <>判断{circle}是奇数还是偶数</>,
    prompt: <>当前选中的{circle}是奇数 5。</>,
    explanation: <>{circle}选的是奇数 5，却没通过 A。<br />可见 A 要求偶数，{circle}只剩 2 和 4。</>,
    tool: "marks",
    tip: "试试「数字标记」，记下这条线索。",
    next: <>点击 B，比较{triangle}和{circle}的大小。</>,
    clue: <>{circle}是偶数</>,
  },
  {
    topic: <>比较{triangle}和{circle}的大小</>,
    prompt: <>当前选中的{triangle}和{circle}都是 5。</>,
    explanation: <>{triangle}和{circle}都是 5，通过了 B。<br />可见两位必须相等，但不一定是 5。</>,
    tool: "history",
    tip: "打开「历史记录」，对比 A 和 B。",
    next: "点击 C，看看密码里有几个 3。",
    clue: <>{triangle}和{circle}相等</>,
  },
  {
    topic: "数一数密码里有几个 3",
    prompt: <>这组数字中，只有{square}是 3。</>,
    explanation: <>通过了 C，说明恰好有一个 3。<br />{triangle}和{circle}都是偶数，3 只能在{square}上。</>,
    tool: "marks",
    tip: "打开「数字标记」，把 3 标绿确认。",
    next: "点击「下一轮」，换组数字测试 D。",
    clue: "恰好有一个 3",
  },
  {
    topic: <>比较{triangle}和 3 的大小</>,
    prompt: <>当前选中的{triangle}是 2，比 3 小。</>,
    explanation: <>{triangle}选的是 2，通过了 D。<br />可见{triangle}必须小于 3。</>,
    tool: "history",
    tip: "看「历史记录」，对比两轮结果。",
    next: "点击「提交答案」，试着破解密码。",
    clue: <>{triangle}小于 3</>,
  },
] as const;

function remainingOdds(markers: Markers) {
  return [1, 3, 5].filter(d => markers[`2-${d}`] !== 2);
}

function MarkHint({ count, markers }: { count: number; markers: Markers }) {
  if (count === 0) return <>先向验证器提问，<br />再把推理结果记在这里。</>;
  if (count >= 3) {
    const mark = markers["1-3"];
    if (mark === 1) return <>记好了！绿色表示已确定，{square}是 3。</>;
    if (mark === 2) return <>现在 3 被划掉了。<br />再点一次，把它标绿确认。</>;
    return <>已知{square}是 3。<br />在{square}这一列点两次 3，标绿确认。</>;
  }
  const remaining = remainingOdds(markers);
  if (!remaining.length) return <>记好了！{circle}只剩 2 和 4。{count === 1 && <><br />关闭标记板，选择 B 继续验证。</>}</>;
  return <>A 告诉我们{circle}是偶数。<br />在{circle}这一列划掉 {remaining.join("、")}。</>;
}

function HistoryHint({ count }: { count: number }) {
  if (!count) return <>还没有提问。<br />测试后，这里会自动记下结果。</>;
  if (count === 1) return <>A 列的红叉表示没通过 A。<br />其余三格空着，表示还没问。</>;
  if (count === 2) return <>同一组数字没通过 A，却通过了 B。<br />每个验证器只检查自己的条件。</>;
  if (count === 3) return <>第一轮问了 A、B、C 各一次。<br />D 还是空白，下一轮再问它。</>;
  return <>第一轮问了 A、B、C。<br />第二轮只问了 D，两轮共问 4 次。</>;
}

function ReadCards({ onStart }: { onStart: () => void }) {
  return (
    <div className="lesson-intro">
      <h3>先看四张标准卡</h3>
      <p>点卡面放大，滑动或点箭头切换。<br />用两轮提问，找出四个隐藏条件。</p>
      <ol className="lesson-clues">
        {questions.map(({ topic }, i) => <li key={LETTERS[i]}><b>{LETTERS[i]}</b>{topic}</li>)}
      </ol>
      <button className="key primary" onClick={onStart}>开始试玩</button>
    </div>
  );
}

function Digits({ code }: { code: Code }) {
  return (
    <span className="confirmed-code">
      {code.map((digit, i) => (
        <span key={i}><ColorShape index={i} size={15} /><span className="sr-only">{SHAPE_NAMES[i]}</span>{digit}</span>
      ))}
    </span>
  );
}

function Guide({ round, proposal, locked, selected, current, verifier, showTip, pending }: {
  round: number; proposal: Code; locked: boolean; selected: number | null; current: TestRecord[]; verifier: number | null;
  showTip: boolean;
  pending: number[];
}) {
  if (!locked) {
    const target = targets[round - 1];
    const ready = target.every((digit, i) => digit === proposal[i]);
    return <>
      <h3>选择测试密码 <Digits code={target} /></h3>
      <p>
        {ready ? <>选好了，点击「锁定密码」。<br />{round === 1 ? "这一轮依次测试 A、B、C。" : "这一轮只需测试 D。"}</>
          : round === 1 ? <>
            {circle}选 5，用奇数测试 A。<br />
            {triangle}也选 5，测试 B 的「两端相等」。<br />
            {square}选 3，测试 C 的「恰好一个 3」。
          </> : <>
            {triangle}只剩 2 和 4，先用 2 测试 D。<br />
            D 只看{triangle}，另外两位不影响结果。<br />
            <strong>测试密码不必满足已知条件。</strong>
          </>}
      </p>
    </>;
  }
  if (selected !== null) {
    return <>
      <h3>测试验证器 {LETTERS[selected]}</h3>
      <p>{questions[selected].prompt}<br />点「测试 {LETTERS[selected]}」，看看验证器的反馈。</p>
    </>;
  }
  const last = current.at(-1);
  if (!last) {
    if (verifier === null) return null;
    return <>
      <h3>选择验证器 {LETTERS[verifier]}</h3>
      <p>点击高亮字母 {LETTERS[verifier]}。<br />卡片下方和操作台上都可以选。</p>
    </>;
  }
  const { explanation, next, tip } = questions[last.cardIndex];
  return <>
    <h3>
      <strong data-pass={last.result}>{LETTERS[last.cardIndex]} {last.result ? "通过" : "未通过"}</strong>
    </h3>
    <p>{explanation}<br />{pending.length
      ? <>回到「数字标记」，在{circle}列划掉 {pending.join("、")}。</>
      : showTip ? tip : next}</p>
  </>;
}

function PracticeBoard({ restart }: { restart: () => void }) {
  const [puzzle] = useState(() => localProblem("L1A40000003J"));
  const [reading, setReading] = useState(true);
  const [round, setRound] = useState(1);
  const [proposal, setProposal] = useState<Code>([0, 0, 0]);
  const [locked, setLocked] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [records, setRecords] = useState<TestRecord[]>([]);
  const [dialog, setDialog] = useState<"history" | "marks" | "answer" | "solved" | null>(null);
  const [markers, setMarkers] = useState<Markers>({});
  const [reviewedAt, setReviewedAt] = useState(0);
  const [answer, setAnswer] = useState<Code>([0, 0, 0]);
  const [wrong, setWrong] = useState(false);
  const current = records.filter(r => r.round === round);
  const results = puzzle.ind.map((_, i) => current.find(r => r.cardIndex === i)?.result);
  // 先问 A、B、C，再换一组数字问 D。最后让玩家自行推理答案。
  const target = targets[round - 1];
  const verifier = records.length < questions.length ? records.length : null;
  const odds = records.length === 1 ? remainingOdds(markers) : [];
  const allowedKeys = records.length >= 3 && markers["1-3"] !== 1
    ? ["1-3"] : odds.map(digit => `2-${digit}`);
  const last = current.at(-1);
  // 卡片、操作台和提示共用当前步骤，完成笔记任务后再开放下一步。
  const tool = last && questions[last.cardIndex].tool;
  const pendingTool = tool === "marks" ? (allowedKeys.length ? tool : undefined)
    : reviewedAt !== records.length ? tool : undefined;
  const canSelect = locked && current.length < 3 && verifier !== null && !pendingTool;

  function closeNotes() {
    if (dialog === pendingTool) setReviewedAt(records.length);
    setDialog(null);
  }

  function select(index: number) {
    if (canSelect && index === verifier) setSelected(index === selected ? null : index);
  }

  function test() {
    if (!canSelect || selected === null || selected !== verifier) return;
    const result = puzzle.verifiers[selected].fn(proposal);
    setRecords([...records, { round, proposal, cardIndex: selected, result }]);
    setSelected(null);
  }

  function editCode() {
    if (pendingTool) return;
    if (current.length === 3 && round === 1) {
      setRound(2);
      setProposal([0, 0, 0]);
    }
    setSelected(null);
    setLocked(false);
  }

  return (
    <section className="lesson" aria-label="引导试玩">
      <div className="lesson-bar">
        <h2>引导试玩</h2>
        {!reading && <>
          <span>第 {round} 轮</span>
          <button onClick={restart}>重来</button>
        </>}
      </div>
      <div className="lesson-grid">
        <div className="lesson-cards">
          <VerifierPanel displayOrder={puzzle.ind.map(id => [id])} results={results}
            selected={selected} canSelect={canSelect} onSelect={select} guidedIndex={verifier ?? undefined} />
          {!reading && <NotesTools suggested={pendingTool} onOpen={setDialog} />}
        </div>
        {reading ? <ReadCards onStart={() => setReading(false)} /> : <div className="lesson-action">
          <div className="lesson-guide" aria-live="polite" aria-atomic="true">
            <Guide round={round} proposal={proposal} locked={locked} current={current} selected={selected}
              verifier={verifier} showTip={!!pendingTool} pending={pendingTool === "marks" && reviewedAt === 1 ? odds : []} />
          </div>
          <GameConsole proposal={proposal} setProposal={setProposal} confirmed={locked ? proposal : null}
            guide={{ target, verifier: pendingTool ?? verifier }}
            results={results} questionCount={current.length} selected={selected}
            confirmCode={() => setLocked(true)} selectVerifier={select} testVerifier={test}
            back={editCode} nextRound={editCode}
            onSubmitAnswer={() => { setWrong(false); setDialog("answer"); }} />
        </div>}
      </div>
      {dialog === "history" && (
        <GameDialog label="试玩记录" onDismiss={closeNotes}>
          <TestHistory records={records} totalCards={puzzle.ind.length} currentRound={round}>
            <p>每行是一轮，图形下方是测试密码。<br />字母下方是验证器的回答。</p>
            <p className="lesson-legend"><strong className="pass">✓ 通过</strong><strong className="fail">✕ 未通过</strong></p>
            <p className="lesson-tip"><HistoryHint count={records.length} /></p>
          </TestHistory>
        </GameDialog>
      )}
      {dialog === "marks" && (
        <GameDialog label="试玩标记" onDismiss={closeNotes}>
          <MarkerBoard markers={markers} allowedKeys={allowedKeys}
            cycleMarker={(col, d) => setMarkers(previous => nextMarkers(previous, col, d))}>
            <p>每列对应一个图形。<br />点一下排除，再点一下确认。<br />正式游戏中点第三次可恢复。</p>
            <p className="lesson-tip" role="status"><MarkHint count={records.length} markers={markers} /></p>
          </MarkerBoard>
        </GameDialog>
      )}
      {dialog === "answer" && (
        <GameDialog label="提交答案" onDismiss={() => setDialog(null)}>
          <section className="answer-sheet paper">
            <h2>提交答案</h2>
            <ol className="lesson-clues">
              {questions.map(({ clue }, i) => <li key={LETTERS[i]}><b>{LETTERS[i]}</b>{clue}</li>)}
            </ol>
            <CodeInput value={answer} onChange={code => { setAnswer(code); setWrong(false); }} />
            {wrong && <p role="status">回答有误，结合已确定的条件再想想吧。</p>}
            <div className="answer-actions">
              <button className="key" onClick={() => setDialog(null)}>返回</button>
              <button className="key submit" disabled={answer.includes(0)} onClick={() => {
                if (answer.every((digit, i) => digit === puzzle.secretCode[i])) setDialog("solved");
                else setWrong(true);
              }}>提交</button>
            </div>
          </section>
        </GameDialog>
      )}
      {dialog === "solved" && (
        <GameDialog label="试玩成功" onDismiss={restart}>
          <section className="answer-sheet paper">
            <h2>答对了！</h2>
            <Digits code={answer} />
            <p>{triangle}和{circle}相等，都是小于 3 的偶数。<br />所以两端只能是 2，{square}是 3。</p>
            <button className="key primary" onClick={restart}>完成试玩</button>
          </section>
        </GameDialog>
      )}
    </section>
  );
}

export function GuidedGame() {
  const [attempt, setAttempt] = useState(0);
  return <PracticeBoard key={attempt} restart={() => setAttempt(attempt + 1)} />;
}
