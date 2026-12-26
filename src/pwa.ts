import { useSyncExternalStore } from "react";
import { isFormOpen, subscribeToForms } from "./ui/formGuard";

const CHECK_INTERVAL_MS = 10 * 60 * 1000;

let updateReady = false;
let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();

function announce(worker: ServiceWorker | null): void {
  waiting = worker;
  updateReady = true;
  listeners.forEach((listener) => listener());
}

/** Offers a new version once it has downloaded in full. The first install is not an update. */
function offerWhenInstalled(worker: ServiceWorker | null): void {
  if (!worker || !navigator.serviceWorker.controller) return;
  if (worker.state === "installed") announce(worker);
  else worker.addEventListener("statechange", () => worker.state === "installed" && announce(worker));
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
    offerWhenInstalled(registration.waiting);
    // The browser may have found a new version before this code started listening.
    offerWhenInstalled(registration.installing);
    registration.addEventListener("updatefound", () => offerWhenInstalled(registration.installing));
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

export type UpdateCheck = "ready" | "latest" | "failed";

/** Looks for a new version now and, if there is one, waits for it to download. */
export async function checkForUpdate(): Promise<UpdateCheck> {
  if (updateReady) return "ready";
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return "failed";
    await registration.update();
    const worker = registration.installing ?? registration.waiting;
    if (!worker) return "latest";
    if (await hasInstalled(worker)) {
      announce(worker);
      return "ready";
    }
  } catch {
    // Offline, or the browser has no service workers.
  }
  return "failed";
}

function hasInstalled(worker: ServiceWorker): Promise<boolean> {
  return new Promise((resolve) => {
    const settle = () => {
      if (worker.state !== "installing") resolve(worker.state !== "redundant");
    };
    worker.addEventListener("statechange", settle);
    settle();
  });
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
