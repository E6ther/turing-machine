import { useEffect, useRef, type KeyboardEventHandler, type ReactNode } from "react";

interface GameDialogProps {
  label: string;
  onDismiss?: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLDialogElement>;
  children: ReactNode;
}

export function GameDialog({ label, onDismiss, onKeyDown, children }: GameDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="game-dialog"
      aria-label={label}
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss?.();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onDismiss?.();
      }}
    >
      {children}
      {onDismiss && <button className="dialog-close" aria-label="关闭" onClick={onDismiss}>×</button>}
    </dialog>
  );
}
