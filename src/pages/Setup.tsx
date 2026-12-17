import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { gamePath } from "../core/puzzleLink";
import type { GameSettings } from "../core/types";
import { prepareGame, useGameStore } from "../store/gameStore";
import { ColorShape } from "../components/ColorShape";
import { SaveConfirmDialog } from "../components/SaveConfirmDialog";
import "./Setup.css";

const MODES = [
  { value: 0, label: "经典", desc: "每个验证器对应一张标准卡。" },
  { value: 1, label: "极限", desc: "每个验证器对应两张标准卡，只有一张生效。" },
  { value: 2, label: "噩梦", desc: "你需要推断每张标准卡对应哪个验证器。" },
];

const DIFFICULTIES = [
  { value: 0, label: "简单" },
  { value: 1, label: "标准" },
  { value: 2, label: "困难" },
];

const VERIFIER_OPTIONS = [4, 5, 6].map(value => ({ value, label: String(value) }));
const SETTINGS_KEY = "turing-machine-last-settings";

function readSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const { m, d, n } = JSON.parse(raw);
      if (MODES.some(option => option.value === m) &&
          DIFFICULTIES.some(option => option.value === d) &&
          VERIFIER_OPTIONS.some(option => option.value === n)) {
        return { m, d, n };
      }
    }
  } catch {
    // 无法读取或解析时使用初始设置。
  }
  return { m: 0, d: 1, n: 4 };
}

function rememberSettings(settings: GameSettings) {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // 浏览器禁用存储时仍可开始游戏。
  }
}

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

type OpenAction = "start" | "search";

export function Setup() {
  const navigate = useNavigate();

  const [settings, setSettings] = useState(readSettings);
  const [searchHash, setSearchHash] = useState("");
  const [pending, setPending] = useState<{ action: OpenAction; replacedHash: string; confirm: () => void } | null>(null);

  const handleOpen = (action: OpenAction, confirm?: () => void) => {
    try {
      if (confirm) {
        setPending(null);
        confirm();
      } else {
        const entry = prepareGame(action === "search" ? searchHash : settings);
        if (entry.needsConfirmation) {
          setPending({ action, ...entry });
          return;
        }
        entry.open();
      }
      if (action === "start") rememberSettings(settings);
      navigate(gamePath(useGameStore.getState().hash), { replace: true });
    } catch (e) {
      alert(e instanceof Error ? e.message : "无法打开题目。");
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
            label="游戏模式" options={MODES} value={settings.m} onChange={m => setSettings({ ...settings, m })}
            icon={m => <ModeIcon mode={m} />}
          />
          <OptionGroup
            label="难度" options={DIFFICULTIES} value={settings.d} onChange={d => setSettings({ ...settings, d })}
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
            label="验证器数量" options={VERIFIER_OPTIONS} value={settings.n} onChange={n => setSettings({ ...settings, n })}
          />
          <button className="setup-key setup-start" onClick={() => handleOpen("start")}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 4.8a2 2 0 0 1 3-1.73l12.45 7.2a2 2 0 0 1 0 3.46L8 20.93a2 2 0 0 1-3-1.73z" />
            </svg>
            开始游戏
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
              placeholder="输入本地或每日挑战题号"
            />
            <button className="setup-key" disabled={!searchHash.trim()}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
              </svg>
              搜索
            </button>
          </div>
        </form>
      </div>
      {pending && <SaveConfirmDialog reason="limit" hash={pending.replacedHash}
        onCancel={() => setPending(null)} onConfirm={() => handleOpen(pending.action, pending.confirm)} />}
    </main>
  );
}
