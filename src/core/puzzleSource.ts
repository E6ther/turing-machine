import { ConnectionError, fetchProblemByHash, fetchRandomProblem, type GameSettings } from "./apiScraper";
import { DIFFICULTIES, MODES } from "./constants";
import { challengeDay, parseDailyHash } from "./daily";
import { localProblem, newLocalProblem } from "./localPuzzle";
import { resolveProblem } from "./machine";
import { isPuzzleHash, normalizeHash, parseLocalHash } from "./puzzleLink";
import type { ApiResponse } from "./types";

async function loadOfficial(request: Promise<ApiResponse>, label: string, signal?: AbortSignal) {
  try {
    return resolveProblem(await request);
  } catch (error) {
    if (signal?.aborted) throw error;
    const reason = error instanceof Error ? error.message : "暂时无法获取题目";
    const message = error instanceof ConnectionError
      ? "无法连接到官方题库，请检查网络连接稍后重试。"
      : `官方题库 · ${label}\n${reason}。请稍后重试。`;
    throw new Error(`${message}\n或在游戏设置中选择「本地生成」开始新题。`, { cause: error });
  }
}

export async function startProblem(settings: GameSettings, local: boolean, signal?: AbortSignal) {
  if (local) return newLocalProblem(settings);
  const { m, d, n } = settings;
  return loadOfficial(fetchRandomProblem(settings, signal), `${MODES[m]} · ${DIFFICULTIES[d]} · ${n} 个验证器`, signal);
}

// 搜索和分享链接共用同一个入口。题号决定来源，不受新游戏设置影响。
export async function openProblem(input: string, signal?: AbortSignal) {
  const hash = normalizeHash(input);
  if (!isPuzzleHash(hash)) throw new Error("题号格式不正确");
  const day = parseDailyHash(hash);
  if (day !== null && day > challengeDay()) throw new Error("这期每日挑战尚未开放，北京时间当天凌晨 4 点更新。");
  if (parseLocalHash(hash)) return localProblem(hash);
  return loadOfficial(fetchProblemByHash(hash, signal), "#" + hash, signal);
}
