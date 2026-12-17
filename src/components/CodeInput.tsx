import { DIGITS, SHAPE_NAMES } from "../core/constants";
import type { Code } from "../core/types";
import { ColorShape } from "./ColorShape";

interface CodeInputProps {
  value: Code;
  onChange: (code: Code) => void;
  target?: Code;
}

export function CodeInput({ value, onChange, target }: CodeInputProps) {
  return (
    <div className="code-pad" role="group" aria-label="选择密码">
      {value.map((digit, i) => (
        <div key={i} className="code-row">
          <ColorShape index={i} size={20} />
          {DIGITS.map((d) => (
            <button
              key={d}
              aria-label={`${SHAPE_NAMES[i]} ${d}`}
              disabled={target && target[i] !== d}
              aria-pressed={digit === d}
              onClick={() => {
                const next: Code = [...value];
                next[i] = d;
                onChange(next);
              }}
            >
              {d}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
