import { useEffect, useRef, type ReactNode } from "react";
import { LETTERS, SHAPE_NAMES } from "../core/constants";
import type { TestRecord } from "../core/types";
import { ColorShape } from "./ColorShape";

interface TestHistoryProps {
  records: TestRecord[];
  totalCards: number;
  currentRound: number;
  children?: ReactNode;
}

export function TestHistory({ records, totalCards, currentRound, children }: TestHistoryProps) {
  const scroll = useRef<HTMLDivElement>(null);
  const latest = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    const box = scroll.current;
    const row = latest.current;
    if (!box || !row) return;
    // 弹窗打开前没有尺寸。显示或调整大小后，定位到最后一条记录，忽略占位行。
    const revealLatest = () => {
      box.scrollTop += row.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
    };
    const observer = new ResizeObserver(revealLatest);
    observer.observe(box);
    return () => observer.disconnect();
  }, [records.length]);

  const rounds = new Map<number, TestRecord[]>();
  for (const record of records) {
    if (!rounds.has(record.round)) rounds.set(record.round, []);
    rounds.get(record.round)!.push(record);
  }
  const rows = [...rounds.values()];
  const letters = [...LETTERS.slice(0, totalCards)];

  return (
    <section className="paper history" aria-label="历史记录">
      <h2>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="3" width="15" height="18" rx="2" />
          <path d="M3 8h4m-4 8h4m4-8h5m-5 4h5m-5 4h3" />
        </svg>
        历史记录
      </h2>
      {children}
      <div ref={scroll} className="history-scroll">
        <table>
          <thead>
            <tr>
              <th>轮</th>
              {SHAPE_NAMES.map((name,i) => (
                <th key={name} aria-label={name}><ColorShape index={i} size={14} /></th>
              ))}
              {letters.map(letter => <th key={letter}>{letter}</th>)}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: Math.max(8, rows.length) }, (_, i) => {
              const row = rows[i];
              return (
                <tr key={i} ref={i === rows.length - 1 ? latest : null}
                  aria-current={row?.[0].round === currentRound ? "step" : undefined} aria-hidden={!row}>
                  <th scope="row">{row?.[0].round}</th>
                  {SHAPE_NAMES.map((name, col) => (
                    <td key={name}>{row && <b>{row[0].proposal[col]}</b>}</td>
                  ))}
                  {letters.map((letter, index) => {
                    const result = row?.find(r => r.cardIndex === index)?.result;
                    return (
                      <td key={letter} data-result={result}>
                        {result === undefined ? "" : result ? "✓" : "✕"}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
