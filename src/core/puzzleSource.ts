import { fetchProblemByHash, fetchRandomProblem, type GameSettings } from "./apiScraper";
import { localProblem, newLocalProblem } from "./localPuzzle";
import { resolveProblem } from "./machine";
import { isPuzzleHash, normalizeHash, parseLocalHash } from "./puzzleLink";

export async function startProblem(settings: GameSettings, local: boolean) {
  return local ? newLocalProblem(settings) : resolveProblem(await fetchRandomProblem(settings));
}

// 搜索和分享链接共用同一个入口。题号决定来源，不受新游戏设置影响。
export async function openProblem(input: string, signal?: AbortSignal) {
  const hash = normalizeHash(input);
  if (!isPuzzleHash(hash)) throw new Error("题号格式不正确");
  if (parseLocalHash(hash)) return localProblem(hash);
  return resolveProblem(await fetchProblemByHash(hash, signal));
}
