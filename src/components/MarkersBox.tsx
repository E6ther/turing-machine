import type { ReactNode } from "react";
import { DIGITS, SHAPE_NAMES } from "../core/constants";
import type { Markers } from "../core/markers";
import { useGameStore } from "../store/gameStore";
import { ColorShape } from "./ColorShape";

export function MarkersBox() {
  const markers = useGameStore((s) => s.markers);
  const cycleMarker = useGameStore((s) => s.cycleMarker);
  const setMarkers = useGameStore((s) => s.setMarkers);

  return <MarkerBoard markers={markers} cycleMarker={cycleMarker} onClear={() => setMarkers({})} />;
}

interface MarkerBoardProps {
  markers: Markers;
  cycleMarker: (col: number, digit: number) => void;
  onClear?: () => void;
  allowedKeys?: string[];
  children?: ReactNode;
}

export function MarkerBoard({ markers, cycleMarker, onClear, allowedKeys, children }: MarkerBoardProps) {
  return (
    <section className="paper markers" aria-label="数字标记">
      <h2>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m4 16 13-13 4 4-13 13-5 1zM14 6l4 4M4 16l4 4"/>
        </svg>
        数字标记
      </h2>
      {children}
      <div className="mark-grid">
        {SHAPE_NAMES.map((name, i) => <ColorShape key={name} index={i} size={20} />)}
        {DIGITS.flatMap(d => SHAPE_NAMES.map((name, col) => {
          const key = `${col}-${d}`;
          const mark = markers[key] ?? 0;
          // 正式对局不传限制，试玩中空列表表示当前没有待标记的数字。
          const allowed = allowedKeys?.includes(key);
          return (
            <button
              key={key}
              disabled={allowed === false}
              onClick={() => cycleMarker(col, d)}
              data-mark={mark}
              aria-label={`${name} ${d}，${["未标记", "确定", "排除"][mark]}${allowed ? "，待标记" : ""}`}
            >
              {d}
            </button>
          );
        }))}
      </div>
      {onClear && (
        <button
          className="clear-marks"
          disabled={!Object.keys(markers).length}
          onClick={() => { if (window.confirm("清空所有数字标记？")) onClear(); }}
        >
          清空标记
        </button>
      )}
    </section>
  );
}
