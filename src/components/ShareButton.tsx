import { useEffect, useRef, useState } from "react";
import { normalizeHash, puzzleLink } from "../core/puzzleLink";
import { PuzzleNumber } from "./PuzzleNumber";

type ShareProps = { hash: string; showNumber?: boolean; label?: string } | { score: string };

export function ShareButton(props: ShareProps) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(resetTimer.current), []);
  const score = "score" in props;
  const showNumber = !score && props.showNumber;
  const action = score ? "复制战绩（不含密码）" : showNumber ? "复制题号" : "复制题目链接";
  async function copy() {
    const text = score ? props.score : showNumber ? "#" + normalizeHash(props.hash) : puzzleLink(props.hash);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.clearTimeout(resetTimer.current);
      resetTimer.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(action, text);
    }
  }

  if (score) {
    return (
      <button className="key primary" onClick={copy} aria-live="polite">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 14V3m-4 4 4-4 4 4M5 10H3v10h18V10h-2" />
        </svg>
        {copied ? "已复制" : "分享战绩"}
      </button>
    );
  }

  if (showNumber) {
    return (
      <button className="puzzle-number" onClick={copy} data-copied={copied}
        title={props.label ? `${action} #${props.hash}` : action}>
        {props.label ?? <PuzzleNumber hash={props.hash} />}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {copied ? <path d="m4 12 5 5L20 6" strokeWidth="3" /> : <>
            <rect x="8" y="8" width="12" height="13" rx="2"/>
            <path d="M15 8V5q0-2-2-2H5Q3 3 3 5v9q0 2 2 2h3"/>
          </>}
        </svg>
        <span className="sr-only" aria-live="polite">{copied ? "题号已复制" : action}</span>
      </button>
    );
  }

  return (
    <button className="share-key" onClick={copy} aria-live="polite" title={action}>
      {copied ? "已复制" : <>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l2-2"/>
        </svg>
        分享
      </>}
    </button>
  );
}
