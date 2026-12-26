import { useSyncExternalStore } from "react";
import { isFormOpen, subscribeToForms } from "./ui/formGuard";

const CHECK_INTERVAL_MS = 60 * 60 * 1000;

let updateReady = false;
let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();

function announce(worker: ServiceWorker | null): void {
  waiting = worker;
  updateReady = true;
  listeners.forEach((listener) => listener());
}

/** Registers the service worker, which keeps the whole app available offline. */
export async function registerServiceWorker(): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const container = navigator.serviceWorker;
  // Another tab may switch to the new version first. This one keeps running and offers to reload.
  const hadController = Boolean(container.controller);
  container.addEventListener("controllerchange", () => {
    if (hadController) announce(null);
  });
  try {
    const { BASE_URL } = import.meta.env;
    const registration = await container.register(`${BASE_URL}sw.js`, { scope: BASE_URL });
    if (registration.waiting && container.controller) announce(registration.waiting);
    registration.addEventListener("updatefound", () => {
      const worker = registration.installing;
      worker?.addEventListener("statechange", () => {
        if (worker.state === "installed" && container.controller) announce(worker);
      });
    });
    // An installed app can stay open for days, so look for new versions when it is reopened.
    let lastCheck = Date.now();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible" || Date.now() - lastCheck < CHECK_INTERVAL_MS) return;
      lastCheck = Date.now();
      registration.update().catch(() => undefined); // Offline; try again later.
    });
  } catch (error) {
    console.warn("Page Days will need a connection to open: no service worker.", error);
  }
}

function reloadWhenFormsClose(): void {
  if (!isFormOpen()) {
    window.location.reload();
    return;
  }
  const unsubscribe = subscribeToForms(() => {
    if (isFormOpen()) return;
    unsubscribe();
    window.location.reload();
  });
}

/** Called only when the reader chooses to refresh. */
export function applyUpdate(): void {
  if (!waiting) {
    reloadWhenFormsClose();
    return;
  }
  navigator.serviceWorker.addEventListener("controllerchange", reloadWhenFormsClose, { once: true });
  waiting.postMessage({ type: "SKIP_WAITING" });
}

export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => updateReady,
  );
}
