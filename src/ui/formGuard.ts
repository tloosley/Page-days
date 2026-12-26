import { useEffect, useSyncExternalStore } from "react";

/** Counts open forms, so that an app update never reloads over someone's typing. */
let openForms = 0;
const listeners = new Set<() => void>();

function change(by: number): void {
  openForms += by;
  listeners.forEach((listener) => listener());
}

export function subscribeToForms(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const isFormOpen = () => openForms > 0;

export function useFormOpen(): boolean {
  return useSyncExternalStore(subscribeToForms, isFormOpen);
}

/** Marks a form as open while `active` is true. */
export function useFormGuard(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    change(1);
    return () => change(-1);
  }, [active]);
}
