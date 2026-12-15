import { useEffect, useRef, type ReactNode } from "react";

interface GameDialogProps {
  label: string;
  onDismiss?: () => void;
  children: ReactNode;
}

export function GameDialog({ label, onDismiss, children }: GameDialogProps) {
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
