import {
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { recoverFocus } from "./focus";
import { useFormGuard } from "./formGuard";
import { CloseIcon } from "./icons";

const FOCUSABLE =
  'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]';

/**
 * A modal dialog: a bottom sheet on phones, centred on larger screens. The native
 * dialog makes the page behind it inert; this adds focus wrapping and restoration.
 */
export function Sheet({
  title,
  onClose,
  dirty = false,
  children,
}: {
  title: string;
  onClose: () => void;
  /** With unsaved typing, a stray tap outside the sheet does not close it. */
  dirty?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useFormGuard(true);

  // The browser can close a dialog itself, for example with Android's back gesture.
  const closedByBrowser = useEffectEvent(onClose);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement;
    const handleClose = () => closedByBrowser();
    dialog.addEventListener("close", handleClose);
    dialog.showModal();
    (dialog.querySelector<HTMLElement>("[data-autofocus]") ?? dialog).focus();
    return () => {
      // Stop listening first: this sheet may be making way for another one.
      dialog.removeEventListener("close", handleClose);
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
      else recoverFocus();
    };
  }, []);

  // iOS draws its keyboard over the page, so lift the sheet clear of it.
  useEffect(() => {
    const viewport = window.visualViewport;
    const dialog = ref.current;
    if (!viewport || !dialog) return;
    const update = () => {
      const covered = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      dialog.style.setProperty("--keyboard", viewport.scale === 1 ? `${covered}px` : "0px");
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  function wrapFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;
    const controls = [...event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = controls[0];
    const last = controls.at(-1);
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === event.currentTarget)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      onKeyDown={wrapFocus}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !dirty) onClose();
      }}
      className="fixed inset-x-0 top-auto bottom-[var(--keyboard,0px)] mx-auto max-h-[calc(100dvh-var(--keyboard,0px)-env(safe-area-inset-top)-1rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-paper text-ink outline-none backdrop:bg-black/50 sm:inset-y-0 sm:my-auto sm:rounded-2xl"
    >
      <div className="px-4 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 id={titleId} className="min-w-0 text-lg font-semibold">
            {title}
          </h2>
          <button type="button" className="icon-btn -mr-2" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
