import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { startProblem } from "../core/puzzleSource";
import { gamePath } from "../core/puzzleLink";
import { openGame, useGameStore } from "../store/gameStore";
import { ColorShape } from "../components/ColorShape";
import "./Setup.css";

const SOURCES = [
  { value: 0, label: "本地生成" },
  { value: 1, label: "官方题库" },
];

const MODES = [
  { value: 0, label: "经典", desc: "每个验证器对应一张标准卡。" },
  { value: 1, label: "极限", desc: "每组两张卡，只有一张生效。" },
  { value: 2, label: "噩梦", desc: "找出每张卡对应的验证器。" },
];

const DIFFICULTIES = [
  { value: 0, label: "简单" },
  { value: 1, label: "标准" },
  { value: 2, label: "困难" },
];

const VERIFIER_OPTIONS = [4, 5, 6].map(value => ({ value, label: String(value) }));

function ModeIcon({ mode }: { mode: number }) {
  return (
    <svg className="mode-icon" viewBox="0 0 56 42" aria-hidden="true">
      {mode !== 0 && (
        <g transform="rotate(-13 24 34)">
          <rect x="11" y="5" width="25" height="32" rx="4" fill="#fffef5" />
          <path d="M16 11h10m-10 5h6" />
        </g>
      )}
      <g transform={mode === 0 ? undefined : "translate(5 0) rotate(10 28 30)"}>
        <rect x="14" y="6" width="28" height="33" rx="5" fill="currentColor" />
        <rect x="14" y="3" width="28" height="33" rx="5" fill={["#76d5f5", "#ffd364", "#c7a5fb"][mode]} />
        <path d="M20 30h2m5 0h2m5 0h2" />
        {mode === 0 && <path d="M28 10l-7 13h14z" fill="#fffef5" />}
        {mode === 1 && <rect x="22" y="11" width="12" height="12" rx="2" fill="#fffef5" />}
        {mode === 2 && <path d="M23 14a5 4 0 1 1 7 4q-2 1-2 3m0 3v.3" strokeWidth="3" />}
      </g>
    </svg>
  );
}

interface OptionGroupProps {
  label: string;
  options: { value: number; label: string; desc?: string }[];
  value: number;
  onChange: (value: number) => void;
  icon?: (value: number) => React.ReactNode;
}

function OptionGroup({ label, options, value, onChange, icon }: OptionGroupProps) {
  const description = options.find(opt => opt.value === value)?.desc;
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="setup-options">
        {options.map(opt => (
          <label key={opt.value}>
            <input
              type="radio"
              name={label}
              value={opt.value}
              className="sr-only"
              checked={value === opt.value}
              onChange={() => onChange(opt.value)}
            />
            <span className="setup-key">{icon?.(opt.value)}{opt.label}</span>
          </label>
        ))}
      </div>
      {description && <p aria-live="polite">{description}</p>}
    </fieldset>
  );
}

export function Setup() {
  const navigate = useNavigate();

  const [source, setSource] = useState(0);
  const [mode, setMode] = useState(0);
  const [difficulty, setDifficulty] = useState(1);
  const [verifierCount, setVerifierCount] = useState(4);
  const [searchHash, setSearchHash] = useState("");
  const [loading, setLoading] = useState<"start" | "search" | null>(null);
  const pending = useRef<AbortController | null>(null);

  // 返回首页续玩时，之前发出的取题请求不能再切换对局。
  useEffect(() => () => pending.current?.abort(), []);

  const handleOpen = async (action: "start" | "search") => {
    if (pending.current || (action === "search" && !searchHash.trim())) return;
    setLoading(action);
    pending.current = new AbortController();
    const { signal } = pending.current;
    try {
      if (action === "search") {
        await openGame(searchHash, signal);
      } else {
        const settings = { m: mode, d: difficulty, n: verifierCount };
        const problem = await startProblem(settings, source === 0, signal);
        if (signal.aborted) return;
        const store = useGameStore.getState();
        if (!store.resumeGame(problem.hash)) store.setProblem(problem);
      }
      if (!signal.aborted) navigate(gamePath(useGameStore.getState().hash), { replace: true });
    } catch (e) {
      if (!signal.aborted) alert(e instanceof Error ? e.message : "获取题目失败，请重试。");
    } finally {
      pending.current = null;
      if (!signal.aborted) setLoading(null);
    }
  };

  return (
    <main className="setup">
      <div className="setup-panel">
        <header>
          <button className="setup-back" onClick={() => navigate("/")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>
            首页
          </button>
          <h1>游戏设置</h1>
          <div className="setup-shapes" aria-hidden="true">
            {[0, 1, 2].map(i => <ColorShape key={i} index={i} size={12} />)}
          </div>
        </header>

        <div className="setup-controls">
          <OptionGroup
            label="题目来源" options={SOURCES} value={source} onChange={setSource}
            icon={value => (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {value === 0 ? (
                  <path d="M9 3h6m-3 0v4M5 7h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zm3 5v2m8-2v2m-6 3h4" />
                ) : (
                  <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18" /></>
                )}
              </svg>
            )}
          />
          <OptionGroup
            label="游戏模式" options={MODES} value={mode} onChange={setMode}
            icon={m => <ModeIcon mode={m} />}
          />
          <OptionGroup
            label="难度" options={DIFFICULTIES} value={difficulty} onChange={setDifficulty}
            icon={level => (
              <svg className="level-icon" viewBox="0 0 18 18" aria-hidden="true">
                {[0, 1, 2].map(i => (
                  <rect key={i} x={i * 6 + 1} y={11 - i * 4} width="4" height={5 + i * 4}
                    rx="1" fill="currentColor" opacity={i <= level ? 1 : .2} />
                ))}
              </svg>
            )}
          />
          <OptionGroup
            label="验证器数量" options={VERIFIER_OPTIONS} value={verifierCount} onChange={setVerifierCount}
          />
          <button className="setup-key setup-start" onClick={() => handleOpen("start")} disabled={!!loading}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 4.8a2 2 0 0 1 3-1.73l12.45 7.2a2 2 0 0 1 0 3.46L8 20.93a2 2 0 0 1-3-1.73z" />
            </svg>
            {loading === "start" ? "加载中…" : "开始游戏"}
          </button>
        </div>

        <form className="setup-search" onSubmit={event => {
          event.preventDefault();
          handleOpen("search");
        }}>
          <label htmlFor="puzzle-id">按题号搜索</label>
          <div>
            <input
              id="puzzle-id"
              autoComplete="off"
              spellCheck={false}
              value={searchHash}
              onChange={event => setSearchHash(event.target.value)}
              placeholder="输入本地或官方题号"
            />
            <button className="setup-key" disabled={!!loading || !searchHash.trim()}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
              </svg>
              {loading === "search" ? "搜索中…" : "搜索"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
