let requested = false;

/**
 * Asks the browser not to evict the database, once per visit, after a save.
 * The app works the same if the browser refuses, so nothing is shown.
 */
export async function requestPersistentStorage(): Promise<void> {
  if (requested) return;
  requested = true;
  try {
    if (!("storage" in navigator) || !("persist" in navigator.storage)) return;
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Refused or unsupported.
  }
}
