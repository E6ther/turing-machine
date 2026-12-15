import { DIGITS, SHAPE_NAMES } from "../core/constants";
import { useGameStore } from "../store/gameStore";
import { ColorShape } from "./ColorShape";

export function MarkersBox() {
  const markers = useGameStore((s) => s.markers);
  const cycleMarker = useGameStore((s) => s.cycleMarker);
  const setMarkers = useGameStore((s) => s.setMarkers);

  return (
    <section className="paper markers" aria-label="数字标记">
      <h2>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="m4 16 13-13 4 4-13 13-5 1zM14 6l4 4M4 16l4 4"/>
        </svg>
        数字标记
      </h2>
      <div className="mark-grid">
        {SHAPE_NAMES.map((name, i) => <ColorShape key={name} index={i} size={20} />)}
        {DIGITS.flatMap(d => SHAPE_NAMES.map((name, col) => {
          const mark = markers[`${col}-${d}`] ?? 0;
          return (
            <button
              key={`${col}-${d}`}
              onClick={() => cycleMarker(col, d)}
              data-mark={mark}
              aria-label={`${name} ${d}，${["未标记", "确定", "排除"][mark]}`}
            >
              {d}
            </button>
          );
        }))}
      </div>
      <button
        className="clear-marks"
        disabled={!Object.keys(markers).length}
        onClick={() => { if (window.confirm("清空所有数字标记？")) setMarkers({}); }}
      >
        清空标记
      </button>
    </section>
  );
}
