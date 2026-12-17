import { useEffect, useRef, useState } from "react";
import { LETTERS } from "../core/constants";
import { GameDialog } from "./GameDialog";

interface VerifierPanelProps {
  displayOrder: number[][];
  results: (boolean | undefined)[];
  selected: number | null;
  canSelect: boolean;
  onSelect: (index: number) => void;
  guidedIndex?: number;
  hiddenMapping?: boolean;
}

function cardImgSrc(cardId: number, size: "small" | "full") {
  const n = String(cardId).padStart(2, "0");
  return `${import.meta.env.BASE_URL}images/criteriacards/${n}-${size}.webp`;
}

function Thumbnail({ cardId, eager }: { cardId: number; eager: boolean }) {
  const frame = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(eager || typeof IntersectionObserver === "undefined");

  useEffect(() => {
    const target = frame.current;
    if (visible || !target) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setVisible(true);
    }, { root: target.closest(".card-window"), rootMargin: "96px 0px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <span ref={frame} className="card-thumbnail">
      {visible && (
        <img src={cardImgSrc(cardId, "small")} alt={`第 ${cardId} 号卡`}
          width="600" height="389" decoding="async" draggable={false} />
      )}
    </span>
  );
}

interface PreviewProps {
  displayOrder: number[][];
  hiddenMapping?: boolean;
  initialCard: number;
  onClose: () => void;
}

function CardPreview({ displayOrder, hiddenMapping, initialCard, onClose }: PreviewProps) {
  // 按画面顺序浏览，极限模式下同组的两张卡相邻。
  const cards = displayOrder.flatMap((group, i) =>
    group.map(id => ({ id, label: hiddenMapping ? "" : LETTERS[i] })));
  const [index, setIndex] = useState(() => cards.findIndex(card => card.id === initialCard));
  const start = useRef<{ x: number; y: number } | null>(null);
  const { id, label } = cards[index];

  function move(step: number) {
    setIndex(i => (i + step + cards.length) % cards.length);
  }

  return (
    <GameDialog label="查看标准卡" onDismiss={onClose} onKeyDown={event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      move(event.key === "ArrowLeft" ? -1 : 1);
    }}>
      <figure className="card-preview">
        <img key={id} src={cardImgSrc(id, "full")} alt={`第 ${id} 号卡`}
          width="1042" height="675" draggable={false}
          onTouchStart={event => {
            const touch = event.touches[0];
            start.current = event.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
          }}
          onTouchCancel={() => { start.current = null; }}
          onTouchEnd={event => {
            const origin = start.current;
            start.current = null;
            if (!origin || event.touches.length) return;
            const touch = event.changedTouches[0];
            const dx = touch.clientX - origin.x;
            const dy = touch.clientY - origin.y;
            if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
          }}
        />
        <figcaption>
          <button aria-label="上一张" onClick={() => move(-1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
          </button>
          <span aria-live="polite" aria-atomic="true">
            {label && `${label} · `}第 {id} 号卡
            <small>{index + 1} / {cards.length}</small>
          </span>
          <button aria-label="下一张" onClick={() => move(1)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </button>
        </figcaption>
      </figure>
    </GameDialog>
  );
}

export function VerifierPanel({ displayOrder, results, selected, canSelect, onSelect, guidedIndex, hiddenMapping }: VerifierPanelProps) {
  const [preview, setPreview] = useState<number | null>(null);
  const paired = displayOrder[0]?.length > 1;
  const windowRef = useRef<HTMLElement>(null);
  const selectedCard = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = windowRef.current;
    const card = selectedCard.current;
    if (!box || !card) return;
    const bounds = box.getBoundingClientRect();
    const rect = card.getBoundingClientRect();
    if (rect.top >= bounds.top && rect.bottom <= bounds.bottom) return;
    // 只滚动卡片区，给选中边框留出空间。
    const delta = rect.top < bounds.top ? rect.top - bounds.top - 5 : rect.bottom - bounds.bottom + 5;
    box.scrollBy({ top: delta, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [selected]);

  return (
    <section ref={windowRef} className="card-window" aria-label="标准卡">
      <div className={`card-grid ${paired ? "paired" : displayOrder.length > 4 ? "many" : ""}`}>
        {displayOrder.map((group, i) => {
          const result = hiddenMapping ? undefined : results[i];
          const active = !hiddenMapping && selected === i;
          const label = hiddenMapping ? "" : LETTERS[i];
          return (
            <div key={group[0]} className="clue" ref={active ? selectedCard : null} data-selected={active} data-result={result}>
              <div className="clue-images">
                {group.map((cardId, j) => (
                  <button
                    key={j}
                    aria-label={hiddenMapping ? `放大第 ${cardId} 号卡` : `放大 ${label} 的第 ${cardId} 号卡`}
                    onClick={() => setPreview(cardId)}
                  >
                    <Thumbnail cardId={cardId} eager={i < (paired ? 1 : 2)} />
                  </button>
                ))}
              </div>
              {hiddenMapping ? <div className="clue-label">{group[0]} 号卡</div> : <button
                className="clue-label"
                aria-pressed={active}
                disabled={!canSelect || result !== undefined || (guidedIndex !== undefined && guidedIndex !== i)}
                onClick={() => onSelect(i)}
              >
                {label}
                {result !== undefined && <span>{result ? "✓ 通过" : "✕ 未通过"}</span>}
                {active && <span>已选中</span>}
              </button>}
            </div>
          );
        })}
      </div>
      {preview !== null && (
        <CardPreview displayOrder={displayOrder} hiddenMapping={hiddenMapping}
          initialCard={preview} onClose={() => setPreview(null)} />
      )}
    </section>
  );
}
