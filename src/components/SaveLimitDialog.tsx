import { SAVE_LIMIT } from "../store/gameStore";
import { GameDialog } from "./GameDialog";
import { PuzzleNumber } from "./PuzzleNumber";
import "./SaveLimitDialog.css";

interface Props {
  replacedHash: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function SaveLimitDialog({ replacedHash, onCancel, onConfirm }: Props) {
  const title = "未完成的游戏已达上限";
  return (
    <GameDialog label={title} onDismiss={onCancel}>
      <section className="save-limit paper">
        <h2>{title}</h2>
        <p>最多可保存 {SAVE_LIMIT} 局。继续开局会删除最久未玩的一局进度。</p>
        <div className="save-limit-target">
          <span>将删除的进度</span>
          <strong><PuzzleNumber hash={replacedHash} /></strong>
        </div>
        <div className="answer-actions">
          <button className="key" onClick={onCancel}>取消</button>
          <button className="key primary" onClick={onConfirm}>继续开局</button>
        </div>
      </section>
    </GameDialog>
  );
}
