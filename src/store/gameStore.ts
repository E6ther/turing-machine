import { create } from "zustand";
import { persist, type PersistStorage } from "zustand/middleware";
import type { Code, Problem, ActiveVerifier, TestRecord } from "../core/types";
import { isCode, resolveProblem } from "../core/machine";

type Mark = 0 | 1 | 2;

interface GameState {
  problem: Problem | null;
  verifiers: ActiveVerifier[];
  displayOrder: number[][];
  records: TestRecord[];
  proposal: Code;
  phase: "idle" | "playing" | "solved" | "failed";
  gamePhase: "code-input" | "verifier-select";
  confirmedCode: Code | null;
  selectedVerifierIndex: number | null;
  currentRound: number;
  mode: number;
  hash: string;
  par: number;
  markers: Record<string, Mark>;

  setProblem: (p: Problem) => void;
  setProposal: (code: Code) => void;
  confirmCode: () => void;
  selectVerifier: (index: number) => void;
  testVerifier: () => boolean | null;
  submitFinalAnswer: (code: Code) => boolean;
  backToCodeInput: () => void;
  nextRound: () => void;
  setMarkers: (markers: Record<string, Mark>) => void;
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

interface PersistedState {
  lawIds: number[];
  records: TestRecord[];
  markers: Record<string, Mark>;
  phase: "idle" | "playing" | "solved" | "failed";
  gamePhase: "code-input" | "verifier-select";
  confirmedCode: Code | null;
  proposal: Code;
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
  const p = saved as PersistedState;
  if (!p || !["playing", "solved", "failed"].includes(p.phase) || !isCode(p.secretCode)) return current;

  let problem: Problem;
  try {
    problem = resolveProblem({
      hash: p.hash, n: p.lawIds.length, law: p.lawIds, code: Number(p.secretCode.join("")),
      ind: p.ind ?? [], fake: p.fake, m: p.mode, d: p.difficulty, par: p.par,
    });
  } catch {
    // 题目或规则损坏时回到正常入口，由题号链接重新取题。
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

  return {
    ...current, problem, verifiers, records, markers, currentRound,
    displayOrder: buildDisplayOrder(problem.ind, problem.mode, problem.fake),
    phase: p.phase,
    gamePhase: confirmed ? "verifier-select" : "code-input",
    confirmedCode: confirmed,
    proposal: confirmed ?? (isCode(p.proposal) ? p.proposal : [1, 1, 1]),
    selectedVerifierIndex: selectable ? selected : null,
    mode: problem.mode,
    hash: problem.hash,
    par: problem.par,
  };
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      problem: null,
      verifiers: [],
      displayOrder: [],
      records: [],
      proposal: [1, 1, 1],
      phase: "idle",
      gamePhase: "code-input",
      confirmedCode: null,
      selectedVerifierIndex: null,
      currentRound: 1,
      mode: 0,
      hash: "",
      par: 0,
      markers: {},

      setProblem: (p) => set({
        problem: p,
        verifiers: p.verifiers,
        displayOrder: buildDisplayOrder(p.ind, p.mode, p.fake),
        records: [],
        proposal: [1, 1, 1],
        phase: "playing",
        gamePhase: "code-input",
        confirmedCode: null,
        selectedVerifierIndex: null,
        currentRound: 1,
        mode: p.mode,
        hash: p.hash,
        par: p.par,
        markers: {},
      }),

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
        if (phase !== "playing" || !problem) return false;
        return (
          code[0] === problem.secretCode[0] &&
          code[1] === problem.secretCode[1] &&
          code[2] === problem.secretCode[2]
        );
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

      cycleMarker: (col, d) => {
        const key = `${col}-${d}`;
        set((s) => {
          const cur = s.markers[key] ?? 0;
          // 未标记 → 排除 → 确定 → 未标记
          const next: Mark = cur === 0 ? 2 : cur === 2 ? 1 : 0;
          if (next === 0) {
            const nextMap = { ...s.markers };
            delete nextMap[key];
            return { markers: nextMap };
          }
          return { markers: { ...s.markers, [key]: next } };
        });
      },

      clearState: () => set({
        problem: null,
        verifiers: [],
        displayOrder: [],
        records: [],
        proposal: [1, 1, 1],
        phase: "idle",
        gamePhase: "code-input",
        confirmedCode: null,
        selectedVerifierIndex: null,
        currentRound: 1,
        mode: 0,
        hash: "",
        par: 0,
        markers: {},
      }),
    }),
    {
      name: "turing-machine-game",
      storage: gameStorage,
      partialize: (state) => ({
        lawIds: state.verifiers.map((v) => v.lawId),
        records: state.records,
        markers: state.markers,
        phase: state.phase,
        gamePhase: state.gamePhase,
        confirmedCode: state.confirmedCode,
        proposal: state.proposal,
        selectedVerifierIndex: state.selectedVerifierIndex,
        currentRound: state.currentRound,
        mode: state.mode,
        hash: state.hash,
        par: state.par,
        secretCode: state.problem?.secretCode,
        difficulty: state.problem?.difficulty ?? 0,
        ind: state.problem?.ind,
        fake: state.problem?.fake,
      }),
      merge: restoreGame,
    },
  ),
);
