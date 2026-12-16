import type { GameSettings } from "./apiScraper";
import { parseDailyHash } from "./daily";

export function normalizeHash(hash: string) {
  return hash.replace(/\s+/g, "").replace(/^#/, "").toUpperCase();
}

// L1 固定生成算法版本。沿用 A-I 编码模式和难度，后接卡数与六位 base36 种子。
export const LOCAL_SEEDS = 36 ** 6;

export function localHash({ m, d, n }: GameSettings, seed: number) {
  if (![0, 1, 2].includes(m) || ![0, 1, 2].includes(d) || ![4, 5, 6].includes(n) ||
      !Number.isInteger(seed) || seed < 0 || seed >= LOCAL_SEEDS) {
    throw new Error("本地题目参数无效");
  }
  return "L1" + "ABCDEFGHI"[3 * m + d] + n + seed.toString(36).padStart(6, "0").toUpperCase();
}

export function parseLocalHash(hash: string) {
  const day = parseDailyHash(hash);
  if (day !== null) return { m: 0, d: 1, n: 6, seed: day };
  if (!/^L1[A-I][456][A-Z0-9]{6}$/.test(hash)) return null;
  const index = hash.charCodeAt(2) - 65;
  return { m: Math.floor(index / 3), d: index % 3, n: Number(hash[3]), seed: parseInt(hash.slice(4), 36) };
}

export function isPuzzleHash(hash: string) {
  return /^[A-I][456][A-Z0-9]{1,8}$/.test(hash) || parseLocalHash(hash) !== null;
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
