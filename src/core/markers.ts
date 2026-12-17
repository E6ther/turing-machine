export type Markers = Record<string, 0 | 1 | 2>;

// 未标记 → 排除 → 确定 → 未标记
export function nextMarkers(markers: Markers, col: number, digit: number): Markers {
  const key = `${col}-${digit}`;
  const next = { ...markers };
  if (markers[key] === 1) delete next[key];
  else next[key] = markers[key] === 2 ? 1 : 2;
  return next;
}
