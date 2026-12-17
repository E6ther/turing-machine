import { challengeDate, parseDailyHash } from "../core/daily";
import { SAVE_LIMIT } from "../store/gameStore";
import { GameDialog } from "./GameDialog";
import { PuzzleNumber } from "./PuzzleNumber";
import "./SaveConfirmDialog.css";

interface Props {
  reason: "limit" | "delete";
  hash: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function SaveConfirmDialog({ reason, hash, onCancel, onConfirm }: Props) {
  const deleting = reason === "delete";
  const title = deleting ? "删除这局存档？" : "未完成的游戏已达上限";
  const day = parseDailyHash(hash);
  return (
    <GameDialog label={title} onDismiss={onCancel}>
      <section className="save-confirm paper">
        <h2>{title}</h2>
        <p>{deleting
          ? "删除后，本局的提问记录和数字标记将无法恢复。"
          : `最多可保存 ${SAVE_LIMIT} 局。继续开局会删除最久未玩的一局进度。`}</p>
        <div className="save-confirm-target">
          <span>{deleting && day !== null ? `每日挑战 · ${challengeDate(day)}` : "将删除的进度"}</span>
          <strong><PuzzleNumber hash={hash} /></strong>
        </div>
        <div className="answer-actions">
          <button className="key" onClick={onCancel}>取消</button>
          <button className="key primary" onClick={onConfirm}>{deleting ? "确认删除" : "继续开局"}</button>
        </div>
      </section>
    </GameDialog>
  );
}
