import { createContext, use, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { describeError } from "../db/errors";
import { CloseIcon } from "./icons";
import { recoverFocus } from "./focus";

const VISIBLE_MS = 8000;

export interface Notice {
  message: string;
  undo?: () => Promise<void>;
}

type Show = (notice: Notice) => void;

const Context = createContext<Show | null>(null);

export function useToast(): Show {
  const show = use(Context);
  if (!show) throw new Error("useToast needs a ToastProvider");
  return show;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<(Notice & { id: number }) | null>(null);
  const [held, setHeld] = useState(false);
  const undoing = useRef(false);

  const show = useCallback<Show>((next) => {
    setHeld(false);
    setNotice((previous) => ({ ...next, id: (previous?.id ?? 0) + 1 }));
  }, []);

  // The countdown pauses while the notice has the pointer or keyboard focus.
  useEffect(() => {
    if (!notice || held) return;
    const timer = setTimeout(() => setNotice(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [notice, held]);

  function dismiss() {
    setHeld(false);
    setNotice(null);
    recoverFocus();
  }

  async function undo(action: () => Promise<void>) {
    // A second tap would be refused, and report that an undo which worked had failed.
    if (undoing.current) return;
    undoing.current = true;
    try {
      await action();
      show({ message: "Undone." });
    } catch (error) {
      show({ message: describeError(error) });
    }
    undoing.current = false;
    recoverFocus();
  }

  const action = notice?.undo;
  return (
    <Context value={show}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tab-bar)+4.75rem)] z-20 flex justify-center px-4"
      >
        {notice && (
          <div
            key={notice.id}
            className="pointer-events-auto flex max-w-md items-center gap-1 rounded-lg bg-ink py-1 pl-4 text-paper shadow-lg [--accent:var(--paper)]"
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
          >
            <p className="min-w-0 py-2">{notice.message}</p>
            {action && (
              <button
                type="button"
                className="min-h-11 shrink-0 rounded-lg px-3 font-semibold underline underline-offset-4"
                onClick={() => void undo(action)}
              >
                Undo
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg"
              onClick={dismiss}
            >
              <CloseIcon className="size-5" />
            </button>
          </div>
        )}
      </div>
    </Context>
  );
}
