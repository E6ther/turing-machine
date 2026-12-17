import type { Code, Problem } from "./types";
import { getLawFn } from "./lawMap";
import { parseLocalHash } from "./puzzleLink";

type PuzzleData = Pick<Problem, "hash" | "secretCode" | "par" | "ind" | "fake"> & { lawIds: number[] };

export function isCode(value: unknown): value is Code {
  return Array.isArray(value) && value.length === 3 &&
    value.every(d => Number.isInteger(d) && d >= 1 && d <= 5);
}

export function resolveProblem({ hash, secretCode, par, ind, fake, lawIds }: PuzzleData): Problem {
  const settings = typeof hash === "string" && parseLocalHash(hash);
  if (!settings) throw new Error("题号格式不正确");
  const { n: count, m: mode, d: difficulty } = settings;
  const validCards = (cards?: number[]) =>
    Array.isArray(cards) && cards.length === count &&
    cards.every(id => Number.isInteger(id) && id >= 1 && id <= 48);
  if (!isCode(secretCode) || !Number.isInteger(par) || par < 0 ||
      !Array.isArray(lawIds) || lawIds.length !== count || !lawIds.every(Number.isInteger) ||
      !validCards(ind) || (mode === 1 && !validCards(fake))) {
    throw new Error("题目数据不完整");
  }
  return {
    secretCode, ind, mode, difficulty, fake, hash, par,
    verifiers: lawIds.map(lawId => ({ lawId, fn: getLawFn(lawId) })),
  };
}
