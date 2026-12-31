import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { errorText } from "../lib/supabase.ts";
import { IconClose } from "./Icons.tsx";

/** Dialog: auf dem Handy von unten, auf grossen Bildschirmen in der Mitte */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="sheet-inner">
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Schliessen"><IconClose /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

let push: ((text: string) => void) | null = null;
export const toast = (text: string) => push?.(text);

export function Toaster() {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    push = (t) => {
      setText(t);
      // Nochmals einblenden hebt die Meldung über ein Fenster, das inzwischen aufgegangen ist
      area.current?.hidePopover?.();
      area.current?.showPopover?.();
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setText(null), 3500);
    };
    return () => {
      push = null;
    };
  }, []);
  return <div ref={area} className="toast-area" role="status" popover="manual">{text && <p className="toast">{text}</p>}</div>;
}

/** Führt eine Aktion aus, sperrt den Knopf solange und zeigt Fehler an */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}

export const ErrorNote = ({ children }: { children: ReactNode }) =>
  children ? <p className="error-note" role="alert">{children}</p> : null;

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children}
    </div>
  );
}
