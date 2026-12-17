import type { GameSettings } from "./types";
import { parseDailyHash } from "./daily";

export function normalizeHash(hash: string) {
  return hash.replace(/\s+/g, "").replace(/^#/, "").toUpperCase();
}

// L1 固定生成算法版本。沿用 A-I 编码模式和难度，后接卡数与八位 base36 种子。
export const LOCAL_SEEDS = 36 ** 8;

export function localHash({ m, d, n }: GameSettings, seed: number) {
  if (![0, 1, 2].includes(m) || ![0, 1, 2].includes(d) || ![4, 5, 6].includes(n) ||
      !Number.isInteger(seed) || seed < 0 || seed >= LOCAL_SEEDS) {
    throw new Error("本地题目参数无效");
  }
  return "L1" + "ABCDEFGHI"[3 * m + d] + n + seed.toString(36).padStart(8, "0").toUpperCase();
}

export function parseLocalHash(hash: string) {
  const day = parseDailyHash(hash);
  if (day === null && !/^L1[A-I][456][A-Z0-9]{8}$/.test(hash)) return null;
  const index = hash.charCodeAt(2) - 65;
  const seed = parseInt(hash.slice(4), day === null ? 36 : 10);
  return { m: Math.floor(index / 3), d: index % 3, n: Number(hash[3]), seed };
}

export function isPuzzleHash(hash: string) {
  return parseLocalHash(hash) !== null;
}

export function gamePath(hash: string) {
  return `/game?h=${encodeURIComponent(normalizeHash(hash))}`;
}

// 从站点入口打开，避免依赖 GitHub Pages 对 /game 路径的 404 回退。
export function puzzleLink(hash: string) {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin);
  url.searchParams.set("h", normalizeHash(hash));
  return url.href;
}
