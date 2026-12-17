import { LETTERS } from "../core/constants";
import type { Code } from "../core/types";
import { useGameStore } from "../store/gameStore";
import { CodeInput } from "./CodeInput";
import { ColorShape } from "./ColorShape";

interface GameControlsProps {
  results: (boolean | undefined)[];
  questionCount: number;
  onSubmitAnswer: () => void;
}

export function GameControls(props: GameControlsProps) {
  const proposal = useGameStore(s => s.proposal);
  const confirmed = useGameStore(s => s.confirmedCode);
  const selected = useGameStore(s => s.selectedVerifierIndex);
  const setProposal = useGameStore(s => s.setProposal);
  const confirmCode = useGameStore(s => s.confirmCode);
  const selectVerifier = useGameStore(s => s.selectVerifier);
  const testVerifier = useGameStore(s => s.testVerifier);
  const nextRound = useGameStore(s => s.nextRound);
  const back = useGameStore(s => s.backToCodeInput);

  return <GameConsole {...props} proposal={proposal} confirmed={confirmed} selected={selected}
    setProposal={setProposal} confirmCode={confirmCode} selectVerifier={selectVerifier}
    testVerifier={testVerifier} nextRound={nextRound} back={back} />;
}

interface ConsoleProps extends GameControlsProps {
  proposal: Code;
  confirmed: Code | null;
  selected: number | null;
  setProposal: (code: Code) => void;
  selectVerifier: (index: number) => void;
  confirmCode: () => void;
  testVerifier: () => void;
  nextRound: () => void;
  back: () => void;
  guide?: { target: Code; verifier: number | "marks" | "history" | null };
}

// 正式游戏和规则页共用操作台，试玩的状态仅由规则页持有。
export function GameConsole({ results, questionCount, onSubmitAnswer, proposal, confirmed, selected,
  setProposal, confirmCode, selectVerifier, testVerifier, nextRound, back, guide }: ConsoleProps) {
  const full = questionCount >= 3;
  const ready = !guide || guide.target.every((digit, i) => digit === proposal[i]);
  const waitingForNotes = typeof guide?.verifier === "string";
  const status = waitingForNotes
    ? (guide.verifier === "marks" ? "请先标记数字" : "请先查看记录")
    : guide?.verifier === null ? "提问完成"
    : `${full ? "本轮已满" : "选择验证器"} ${questionCount}/3`;

  return (
    <section className="console-panel" aria-label="本轮操作">
      {confirmed ? (
        <div className="test-panel">
          <div className="test-status">
            <div className="confirmed-code" aria-label="本轮测试密码">
              {confirmed.map((d,i) => <span key={i}><ColorShape index={i} size={15} />{d}</span>)}
            </div>
            <strong>{status}</strong>
          </div>
          <div className="letter-keys">
            {results.map((result, i) => (
              <button
                key={i}
                aria-pressed={selected === i}
                aria-label={result === undefined ? undefined : `${LETTERS[i]} ${result ? "通过" : "未通过"}`}
                data-result={result}
                onClick={() => selectVerifier(i)}
                disabled={full || result !== undefined || (!!guide && guide.verifier !== i)}
              >
                {LETTERS[i]}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <CodeInput value={proposal} onChange={setProposal} target={guide?.target} />
      )}
      <div className="console-actions">
        {confirmed ? (
          <>
            <button className={full && !waitingForNotes ? "key primary" : "key"}
              disabled={waitingForNotes || (!!guide && questionCount > 0 && !full)}
              onClick={questionCount ? nextRound : back}>
              {questionCount ? "下一轮" : "返回"}
            </button>
            <button className="key test" disabled={full || selected === null} onClick={testVerifier}>
              测试{selected !== null && ` ${LETTERS[selected]}`}
            </button>
          </>
        ) : (
          <button className="key primary" disabled={!ready} onClick={confirmCode}>验证密码</button>
        )}
        <button className="key submit" disabled={!!guide && guide.verifier !== null} onClick={onSubmitAnswer}>提交答案</button>
      </div>
    </section>
  );
}
