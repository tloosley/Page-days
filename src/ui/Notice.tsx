import type { ReactNode } from "react";
import { CloseIcon } from "./icons";

export function DismissibleNotice({
  title,
  onDismiss,
  children,
}: {
  title: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="mb-6 rounded-xl bg-accent-soft py-2 pr-1 pl-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        <button
          type="button"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg"
          aria-label={`Dismiss: ${title}`}
          onClick={onDismiss}
        >
          <CloseIcon className="size-5" />
        </button>
      </div>
      <div className="space-y-2 pr-3 pb-2">{children}</div>
    </section>
  );
}
