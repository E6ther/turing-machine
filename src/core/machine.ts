import type { Code, ApiResponse, Problem } from "./types";
import { getLawFn } from "./lawMap";
import { isPuzzleHash, normalizeHash } from "./puzzleLink";

export function resolveProblem(api: ApiResponse): Problem {
  const count = Number(api.n);
  const mode = Number(api.m);
  const difficulty = Number(api.d);
  const validCards = (cards?: number[]) =>
    Array.isArray(cards) && cards.length === count &&
    cards.every(id => Number.isInteger(id) && id >= 1 && id <= 48);
  // 换题前校验完整题目，避免用残缺的响应覆盖现有进度。
  if (!isPuzzleHash(normalizeHash(api.hash)) || ![4, 5, 6].includes(count) ||
      ![0, 1, 2].includes(mode) || ![0, 1, 2].includes(difficulty) ||
      !Array.isArray(api.law) || api.law.length !== count ||
      !validCards(api.ind) || (mode === 1 && !validCards(api.fake))) {
    throw new Error("题目数据不完整");
  }
  return {
    secretCode: parseCode(String(api.code)),
    verifiers: api.law.map((lawId) => ({ lawId, fn: getLawFn(lawId) })),
    ind: api.ind,
    mode,
    difficulty,
    fake: api.fake,
    hash: api.hash,
    par: api.par,
  };
}

function parseCode(s: string): Code {
  const digits = s.split("").map(Number);
  if (digits.length !== 3 || digits.some((d) => !Number.isInteger(d) || d < 1 || d > 5))
    throw new Error("题目密码格式无效");
  return digits as Code;
}
