type Tool = "history" | "marks";

export function NotesTools({ onOpen, suggested }: { onOpen: (tool: Tool) => void; suggested?: Tool }) {
  return (
    <div className="notes-tools">
      <button aria-haspopup="dialog" data-suggested={suggested === "history"} onClick={() => onOpen("history")}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2" /></svg>
        历史记录
      </button>
      <button aria-haspopup="dialog" data-suggested={suggested === "marks"} onClick={() => onOpen("marks")}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16 13-13 4 4-13 13-5 1zM14 6l4 4M4 16l4 4"/></svg>
        数字标记
      </button>
    </div>
  );
}
