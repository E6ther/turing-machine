import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";
import type { Code, Problem, ActiveVerifier, TestRecord, GameSettings } from "../core/types";
import { isCode, resolveProblem } from "../core/machine";
import { normalizeHash } from "../core/puzzleLink";
import { localProblem, newLocalProblem } from "../core/localPuzzle";
import { nextMarkers, type Markers } from "../core/markers";

interface GameState {
  problem: Problem | null;
  verifiers: ActiveVerifier[];
  displayOrder: number[][];
  records: TestRecord[];
  proposal: Code;
  lastAttempt: Code | null;
  penaltyRounds: number;
  penaltyRoundNumbers: number[];
  phase: "idle" | "playing" | "solved" | "failed";
  gamePhase: "code-input" | "verifier-select";
  confirmedCode: Code | null;
  selectedVerifierIndex: number | null;
  currentRound: number;
  mode: number;
  hash: string;
  par: number;
  markers: Markers;
  paused: SavedGame[];

  setProblem: (p: Problem) => void;
  resumeGame: (hash: string) => boolean;
  deleteSave: (hash: string) => void;
  setProposal: (code: Code) => void;
  confirmCode: () => void;
  selectVerifier: (index: number) => void;
  testVerifier: () => boolean | null;
  submitFinalAnswer: (code: Code) => boolean;
  backToCodeInput: () => void;
  nextRound: () => void;
  setMarkers: (markers: Markers) => void;
  cycleMarker: (col: number, d: number) => void;
  clearState: () => void;
}

function buildDisplayOrder(ind: number[], mode: number, fake?: number[]): number[][] {
  if (mode === 1 && fake) {
    return ind.map((id, i) => [id, fake[i]].sort((a, b) => a - b));
  }
  if (mode === 2) {
    return [...ind].sort((a, b) => a - b).map((id) => [id]);
  }
  return ind.map((id) => [id]);
}

interface SavedGame {
  lawIds: number[];
  records: TestRecord[];
  markers: Markers;
  phase: "idle" | "playing" | "solved" | "failed";
  gamePhase: "code-input" | "verifier-select";
  confirmedCode: Code | null;
  proposal: Code;
  lastAttempt?: Code | null;
  penaltyRounds: number;
  penaltyRoundNumbers?: number[];
  selectedVerifierIndex: number | null;
  currentRound: number;
  mode: number;
  hash: string;
  par: number;
  secretCode?: Code;
  difficulty: number;
  ind?: number[];
  fake?: number[];
}

interface PersistedState extends SavedGame {
  paused?: SavedGame[];
}

export const SAVE_LIMIT = 5;

function snapshot(state: GameState): SavedGame {
  return {
    lawIds: state.verifiers.map(v => v.lawId),
    records: state.records,
    markers: state.markers,
    phase: state.phase,
    gamePhase: state.gamePhase,
    confirmedCode: state.confirmedCode,
    proposal: state.proposal,
    lastAttempt: state.lastAttempt,
    penaltyRounds: state.penaltyRounds,
    penaltyRoundNumbers: state.penaltyRoundNumbers,
    selectedVerifierIndex: state.selectedVerifierIndex,
    currentRound: state.currentRound,
    mode: state.mode,
    hash: state.hash,
    par: state.par,
    secretCode: state.problem?.secretCode,
    difficulty: state.problem?.difficulty ?? 0,
    ind: state.problem?.ind,
    fake: state.problem?.fake,
  };
}

// 当前局由原有的持久化逻辑实时保存，切换时才把它放入暂停列表。
export function unfinishedGames(state: GameState) {
  return state.phase === "playing" ? [snapshot(state), ...state.paused] : state.paused;
}

function otherGames(state: GameState, hash: string) {
  const target = normalizeHash(hash);
  return unfinishedGames(state)
    .filter(game => normalizeHash(game.hash) !== target)
    .slice(0, SAVE_LIMIT - 1);
}

let warnedAboutStorage = false;
const gameStorage: PersistStorage<PersistedState> = {
  getItem(key) {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      if (!warnedAboutStorage) {
        warnedAboutStorage = true;
        window.alert("浏览器无法保存进度。可以继续游戏，但刷新或关闭页面后可能丢失进度。");
      }
    }
  },
  removeItem: key => window.localStorage.removeItem(key),
};

function restoreGame(saved: unknown, current: GameState): GameState {
  const p = saved as SavedGame;
  if (!p || !["playing", "solved", "failed"].includes(p.phase) || !isCode(p.secretCode)) return current;

  let problem: Problem;
  try {
    problem = resolveProblem({
      hash: p.hash, lawIds: p.lawIds, secretCode: p.secretCode,
      ind: p.ind ?? [], fake: p.fake, par: p.par,
    });
  } catch {
    // 单独跳过无效题号或损坏的存档，保留其余进度。
    return current;
  }

  const { verifiers } = problem;
  const currentRound = Number.isSafeInteger(p.currentRound) && p.currentRound > 0 ? p.currentRound : 1;
  const records: TestRecord[] = [];
  const seen = new Set<number>();
  for (const r of Array.isArray(p.records) ? p.records : []) {
    if (!r || !isCode(r.proposal) || !Number.isInteger(r.round) || r.round < 1 ||
        r.round > currentRound || !Number.isInteger(r.cardIndex) || !verifiers[r.cardIndex]) continue;
    const last = records.at(-1);
    if (last && r.round < last.round) continue;
    if (last?.round !== r.round) seen.clear();
    else if (r.proposal.join("") !== last.proposal.join("")) continue;
    if (seen.size >= 3 || seen.has(r.cardIndex)) continue;
    seen.add(r.cardIndex);
    records.push({ ...r, result: verifiers[r.cardIndex].fn(r.proposal) });
  }

  const round = records.filter(r => r.round === currentRound);
  const confirmed = round[0]?.proposal ??
    (p.gamePhase === "verifier-select" && isCode(p.confirmedCode) ? p.confirmedCode : null);
  const selected = p.selectedVerifierIndex;
  const selectable = confirmed && selected !== null && Number.isInteger(selected) &&
    verifiers[selected] && round.length < 3 && !round.some(r => r.cardIndex === selected);
  const markers = Object.fromEntries(Object.entries(p.markers ?? {}).filter(([key, mark]) =>
    /^[0-2]-[1-5]$/.test(key) && (mark === 1 || mark === 2)
  ));

  // 旧存档可能只有惩罚总数，不能推断具体发生位置。
  const penaltyRounds = Number.isSafeInteger(p.penaltyRounds) && p.penaltyRounds > 0 ? p.penaltyRounds : 0;
  const askedRounds = new Set(records.map(r => r.round));
  const penaltyRoundNumbers = Array.isArray(p.penaltyRoundNumbers)
    ? [...new Set(p.penaltyRoundNumbers.filter(n =>
      Number.isInteger(n) && n > 0 && n < currentRound && !askedRounds.has(n)
    ))].slice(0, penaltyRounds)
    : [];

  return {
    ...current, problem, verifiers, records, markers, currentRound, penaltyRounds, penaltyRoundNumbers,
    displayOrder: buildDisplayOrder(problem.ind, problem.mode, problem.fake),
    phase: p.phase,
    gamePhase: confirmed ? "verifier-select" : "code-input",
    confirmedCode: confirmed,
    proposal: confirmed ?? (isCode(p.proposal) ? p.proposal : [1, 1, 1]),
    lastAttempt: isCode(p.lastAttempt) ? p.lastAttempt : null,
    selectedVerifierIndex: selectable ? selected : null,
    mode: problem.mode,
    hash: problem.hash,
    par: problem.par,
  };
}

function restoreGames(saved: unknown, current: GameState): GameState {
  const active = restoreGame(saved, current);
  const paused: SavedGame[] = [];
  const others = (saved as PersistedState | null)?.paused;
  const seen = new Set([normalizeHash(active.hash)]);
  if (Array.isArray(others)) {
    for (const item of others) {
      const game = restoreGame(item, current);
      if (game === current || game.phase !== "playing") continue;
      const hash = normalizeHash(game.hash);
      if (seen.has(hash)) continue;
      seen.add(hash);
      paused.push(snapshot(game));
      if (paused.length === SAVE_LIMIT - Number(active.phase === "playing")) break;
    }
  }
  return { ...active, paused };
}

function emptyGame() {
  return {
    problem: null,
    verifiers: [],
    displayOrder: [],
    records: [],
    proposal: [1, 1, 1] as Code,
    lastAttempt: null,
    penaltyRounds: 0,
    penaltyRoundNumbers: [],
    phase: "idle" as const,
    gamePhase: "code-input" as const,
    confirmedCode: null,
    selectedVerifierIndex: null,
    currentRound: 1,
    mode: 0,
    hash: "",
    par: 0,
    markers: {},
  };
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      ...emptyGame(),
      paused: [],

      setProblem: (p) => set(state => ({
        ...emptyGame(),
        paused: otherGames(state, p.hash),
        problem: p,
        verifiers: p.verifiers,
        displayOrder: buildDisplayOrder(p.ind, p.mode, p.fake),
        phase: "playing",
        mode: p.mode,
        hash: p.hash,
        par: p.par,
      })),

      resumeGame: (input) => {
        const state = get();
        const hash = normalizeHash(input);
        if (state.phase === "playing" && normalizeHash(state.hash) === hash) return true;
        const saved = state.paused.find(game => normalizeHash(game.hash) === hash);
        if (!saved) return false;
        const restored = restoreGame(saved, state);
        if (restored === state) return false;
        set({ ...restored, paused: otherGames(state, hash) });
        return true;
      },

      deleteSave: (input) => {
        const hash = normalizeHash(input);
        const state = get();
        if (state.phase === "playing" && normalizeHash(state.hash) === hash) {
          set(emptyGame());
        } else {
          set({ paused: state.paused.filter(game => normalizeHash(game.hash) !== hash) });
        }
      },

      setProposal: (code) => {
        if (get().phase === "playing") set({ proposal: code });
      },

      confirmCode: () => {
        if (get().phase !== "playing") return;
        set((s) => ({
          confirmedCode: [...s.proposal] as Code,
          gamePhase: "verifier-select",
          selectedVerifierIndex: null,
        }));
      },

      selectVerifier: (index) => {
        if (get().phase !== "playing") return;
        set((s) => ({
          selectedVerifierIndex: s.selectedVerifierIndex === index ? null : index,
        }));
      },

      testVerifier: () => {
        if (get().phase !== "playing") return null;
        const { confirmedCode, verifiers, selectedVerifierIndex, currentRound, records } = get();
        if (!confirmedCode || selectedVerifierIndex === null || !verifiers[selectedVerifierIndex]) return null;
        const round = records.filter((r) => r.round === currentRound);
        if (round.length >= 3 || round.some((r) => r.cardIndex === selectedVerifierIndex)) return null;
        const result = verifiers[selectedVerifierIndex].fn(confirmedCode);
        const record: TestRecord = {
          round: currentRound,
          proposal: confirmedCode,
          cardIndex: selectedVerifierIndex,
          result,
        };
        set((s) => ({
          records: [...s.records, record],
          selectedVerifierIndex: null,
        }));
        return result;
      },

      submitFinalAnswer: (code) => {
        const { phase, problem } = get();
        if (phase !== "playing" || !problem || !isCode(code)) return false;
        const correct = (
          code[0] === problem.secretCode[0] &&
          code[1] === problem.secretCode[1] &&
          code[2] === problem.secretCode[2]
        );
        if (!correct) set(s => {
          // 已经提问则保留本轮，尚未提问则直接用当前轮记惩罚。
          const penaltyRound = s.records.at(-1)?.round === s.currentRound ? s.currentRound + 1 : s.currentRound;
          return {
            lastAttempt: code,
            penaltyRounds: s.penaltyRounds + 1,
            penaltyRoundNumbers: [...s.penaltyRoundNumbers, penaltyRound],
            currentRound: penaltyRound + 1,
            confirmedCode: null,
            selectedVerifierIndex: null,
            gamePhase: "code-input",
          };
        });
        return correct;
      },

      backToCodeInput: () => {
        if (get().phase !== "playing") return;
        set({
          confirmedCode: null,
          gamePhase: "code-input",
          selectedVerifierIndex: null,
        });
      },

      nextRound: () => {
        if (get().phase !== "playing") return;
        set((s) => ({
          confirmedCode: null,
          gamePhase: "code-input",
          selectedVerifierIndex: null,
          currentRound: s.currentRound + 1,
        }));
      },

      setMarkers: (markers) => set({ markers }),

      cycleMarker: (col, d) => set(s => ({ markers: nextMarkers(s.markers, col, d) })),

      clearState: () => set({ ...emptyGame(), paused: [] }),
    }),
    {
      name: "turing-machine-game",
      storage: gameStorage,
      partialize: (state) => ({
        ...snapshot(state),
        paused: state.paused,
      }),
      merge: restoreGames,
    },
  ),
);

// 指定题号先校验，随机开局则等确认后再抽题，取消时不改动近期题目记录。
export function prepareGame(input: string | GameSettings) {
  const games = unfinishedGames(useGameStore.getState());
  const hash = typeof input === "string" ? normalizeHash(input) : null;
  const saved = games.some(game => game.hash === hash);
  const problem = typeof input === "string" && !saved ? localProblem(input) : null;

  function open() {
    const store = useGameStore.getState();
    if (typeof input === "string") {
      if (!store.resumeGame(input)) store.setProblem(problem ?? localProblem(input));
    } else {
      const next = newLocalProblem(input);
      if (!store.resumeGame(next.hash)) store.setProblem(next);
    }
  }

  const oldest = !saved && games.length === SAVE_LIMIT ? games.at(-1) : undefined;
  return oldest
    ? { needsConfirmation: true as const, replacedHash: oldest.hash, confirm: open }
    : { needsConfirmation: false as const, open };
}
