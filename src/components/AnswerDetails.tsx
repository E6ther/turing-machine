import { useState } from "react";
import { LETTERS, SHAPE_NAMES } from "../core/constants";
import { getCard } from "../core/criteriaCards";
import type { Problem } from "../core/types";

// 同一个条件在接口中也可以用反向比较或等值表示。
const equivalent: Record<number, number> = {
  5: 142, 10: 138, 15: 143,
  92: 144, 94: 139, 96: 140, 97: 141,
};

function RuleImage({ cardId, lawId }: { cardId: number; lawId: number }) {
  const [failed, setFailed] = useState(false);
  const card = getCard(cardId);
  const rule = card?.candidates.find(c => c.lawId === lawId || c.lawId === equivalent[lawId]);
  const text = (rule?.desc ?? card?.name ?? "规则图暂不可用")
    .replaceAll("▲", SHAPE_NAMES[0]).replaceAll("■", SHAPE_NAMES[1]).replaceAll("●", SHAPE_NAMES[2]);

  // 201–204 是本地补充规则，没有对应的官方图示。
  if (lawId >= 201 || failed) return <span>{text}</span>;
  return (
    <img
      src={`${import.meta.env.BASE_URL}images/laws/${lawId}_Mini_CNS.jpg`}
      alt={text}
      width="300"
      height="122"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

export function AnswerDetails({ problem, initiallyOpen }: { problem: Problem; initiallyOpen: boolean }) {
  return (
    <details className="answer-details" open={initiallyOpen} onToggle={event => {
      const details = event.currentTarget;
      if (details.open && !initiallyOpen) details.scrollIntoView({ block: "nearest" });
    }}>
      <summary>
        答案解析
        <span className="details-toggle">
          <span className="collapse-label">收起</span>
          <span className="expand-label">展开</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </span>
      </summary>
      <ol>
        {problem.verifiers.map(({ lawId }, i) => (
          <li key={i}>
            <b>{LETTERS[i]}</b>
            <RuleImage cardId={problem.ind[i]} lawId={lawId} />
            <small>{problem.ind[i]} 号卡</small>
          </li>
        ))}
      </ol>
    </details>
  );
}
