import { useEffect, useRef, type ReactNode } from "react";
import { LETTERS, SHAPE_NAMES } from "../core/constants";
import { roundHistory } from "../core/result";
import type { TestRecord } from "../core/types";
import { ColorShape } from "./ColorShape";

interface TestHistoryProps {
  records: TestRecord[];
  totalCards: number;
  currentRound: number;
  penaltyRoundNumbers?: number[];
  children?: ReactNode;
}

export function TestHistory({ records, totalCards, currentRound, penaltyRoundNumbers, children }: TestHistoryProps) {
  const rows = roundHistory(records, totalCards, penaltyRoundNumbers);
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
  }, [records.length, rows.length]);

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
                  aria-current={row?.round === currentRound ? "step" : undefined} aria-hidden={!row}>
                  <th scope="row">{row?.round}</th>
                  {row?.proposal === null ? <td className="penalty-label" colSpan={3}>答错惩罚</td> : SHAPE_NAMES.map((name, col) => (
                    <td key={name}>{row?.proposal && <b>{row.proposal[col]}</b>}</td>
                  ))}
                  {letters.map((letter, index) => {
                    const result = row?.cells[index];
                    return (
                      <td key={letter} data-result={result}>
                        {typeof result === "boolean" && (result ? "✓" : "✕")}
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
