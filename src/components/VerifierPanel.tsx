import { useState } from "react";
import { LETTERS } from "../core/constants";
import { GameDialog } from "./GameDialog";

interface VerifierPanelProps {
  displayOrder: number[][];
  results: (boolean | undefined)[];
  selected: number | null;
  canSelect: boolean;
  onSelect: (index: number) => void;
}

function cardImgSrc(cardId: number) {
  const n = String(cardId).padStart(2, "0");
  return `${import.meta.env.BASE_URL}images/criteriacards/TM_GameCards_CNS-${n}.png`;
}

export function VerifierPanel({ displayOrder, results, selected, canSelect, onSelect }: VerifierPanelProps) {
  const [preview, setPreview] = useState<{ cardId: number; label: string } | null>(null);
  const paired = displayOrder[0]?.length > 1;

  return (
    <section className="card-window" aria-label="标准卡">
      <div className={`card-grid ${paired ? "paired" : displayOrder.length > 4 ? "many" : ""}`}>
        {displayOrder.map((group, i) => {
          const result = results[i];
          const label = LETTERS[i];
          return (
            <div key={label} className="clue" data-selected={selected === i} data-result={result}>
              <div className="clue-images">
                {group.map((cardId, j) => (
                  <button
                    key={j}
                    aria-label={`放大 ${label} 的第 ${cardId} 号卡`}
                    onClick={() => setPreview({ cardId, label })}
                  >
                    <img src={cardImgSrc(cardId)} alt={`第 ${cardId} 号卡`} width="1042" height="675" draggable={false} />
                  </button>
                ))}
              </div>
              <button
                className="clue-label"
                aria-pressed={selected === i}
                disabled={!canSelect || result !== undefined}
                onClick={() => onSelect(i)}
              >
                {label}
                {result !== undefined && <span>{result ? "✓ 通过" : "✕ 未通过"}</span>}
                {selected === i && <span>已选中</span>}
              </button>
            </div>
          );
        })}
      </div>
      {preview && (
        <GameDialog label="查看标准卡" onDismiss={() => setPreview(null)}>
          <figure className="card-preview">
            <img src={cardImgSrc(preview.cardId)} alt={`第 ${preview.cardId} 号卡`} />
            <figcaption>{preview.label} · 第 {preview.cardId} 号卡</figcaption>
          </figure>
        </GameDialog>
      )}
    </section>
  );
}
