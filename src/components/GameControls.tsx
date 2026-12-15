import { LETTERS } from "../core/constants";
import { useGameStore } from "../store/gameStore";
import { CodeInput } from "./CodeInput";
import { ColorShape } from "./ColorShape";

interface GameControlsProps {
  results: (boolean | undefined)[];
  questionCount: number;
  onSubmitAnswer: () => void;
}

export function GameControls({ results, questionCount, onSubmitAnswer }: GameControlsProps) {
  const proposal = useGameStore(s => s.proposal);
  const confirmed = useGameStore(s => s.confirmedCode);
  const selected = useGameStore(s => s.selectedVerifierIndex);
  const setProposal = useGameStore(s => s.setProposal);
  const confirmCode = useGameStore(s => s.confirmCode);
  const selectVerifier = useGameStore(s => s.selectVerifier);
  const testVerifier = useGameStore(s => s.testVerifier);
  const nextRound = useGameStore(s => s.nextRound);
  const back = useGameStore(s => s.backToCodeInput);
  const full = questionCount >= 3;

  return (
    <section className="console-panel" aria-label="本轮操作">
      {confirmed ? (
        <div className="test-panel">
          <div className="test-status">
            <div className="confirmed-code" aria-label="本轮密码">
              {confirmed.map((d,i) => <span key={i}><ColorShape index={i} size={15} />{d}</span>)}
            </div>
            <strong>{full ? "本轮已满" : "选择验证器"} {questionCount}/3</strong>
          </div>
          <div className="letter-keys">
            {results.map((result, i) => (
              <button
                key={i}
                aria-pressed={selected === i}
                aria-label={result === undefined ? undefined : `${LETTERS[i]} ${result ? "通过" : "未通过"}`}
                data-result={result}
                onClick={() => selectVerifier(i)}
                disabled={full || result !== undefined}
              >
                {LETTERS[i]}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <CodeInput value={proposal} onChange={setProposal} />
      )}
      <div className="console-actions">
        {confirmed ? (
          <>
            <button className={full ? "key primary" : "key"} onClick={questionCount ? nextRound : back}>
              {questionCount ? "下一轮" : "返回"}
            </button>
            <button className="key test" disabled={full || selected === null} onClick={testVerifier}>
              测试{selected !== null && ` ${LETTERS[selected]}`}
            </button>
          </>
        ) : (
          <button className="key primary" onClick={confirmCode}>验证密码</button>
        )}
        <button className="key submit" onClick={onSubmitAnswer}>提交答案</button>
      </div>
    </section>
  );
}
