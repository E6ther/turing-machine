import { normalizeHash } from "../core/puzzleLink";

export function PuzzleNumber({ hash }: { hash: string }) {
  const id = normalizeHash(hash);
  return (
    <span className="font-puzzle whitespace-nowrap">
      <span>#{id.slice(0, 2)}</span>
      <span className="mx-[0.18em]">{id.slice(2, 4)}</span>
      <span>{id.slice(4)}</span>
    </span>
  );
}
