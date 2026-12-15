import { useState } from "react";

type ShareProps = { hash: string; showNumber?: boolean } | { score: string };

export function ShareButton(props: ShareProps) {
  const [copied, setCopied] = useState(false);
  const score = "score" in props;
  const showNumber = !score && props.showNumber;
  async function copy() {
    const text = score ? props.score : "#" + props.hash.replace(/\s+/g, "");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt(score ? "复制战绩（不含密码）" : "请复制题号", text);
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

  return (
    <button className={showNumber ? undefined : "share-key"} onClick={copy} aria-live="polite" title="复制题号">
      {showNumber && (copied ? "已复制题号" : "#" + props.hash.trim())}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="8" y="8" width="12" height="13" rx="2"/>
        <path d="M15 8V5q0-2-2-2H5Q3 3 3 5v9q0 2 2 2h3"/>
      </svg>
      {!showNumber && (copied ? "已复制" : "分享")}
    </button>
  );
}
