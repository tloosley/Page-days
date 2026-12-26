import { applyUpdate, useUpdateReady } from "../pwa";
import { useFormOpen } from "./formGuard";

/** Offers a new version once it has downloaded, but not while a form is open. */
export function UpdateNotice() {
  const ready = useUpdateReady();
  const formOpen = useFormOpen();
  return (
    <div role="status" className="sticky top-0 z-20">
      {ready && !formOpen && (
        <div className="border-b border-line bg-accent-soft pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-1">
            <p>A new version is ready.</p>
            <button type="button" className="btn btn-quiet -mr-2 px-2" onClick={applyUpdate}>
              Refresh to update
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
