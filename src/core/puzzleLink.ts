export function normalizeHash(hash: string) {
  return hash.replace(/\s+/g, "").replace(/^#/, "").toUpperCase();
}

export function isPuzzleHash(hash: string) {
  return /^[A-I][456][A-Z0-9]{1,8}$/.test(hash);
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
