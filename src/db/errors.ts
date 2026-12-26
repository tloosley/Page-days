/** Something the reader can put right, with a message to show as it is. */
export class UserError extends Error {
  override name = "UserError";
}

function hasName(error: unknown, name: string): boolean {
  let current: unknown = error;
  while (current instanceof Error) {
    if (current.name === name) return true;
    // Dexie keeps the browser's own error in `inner`.
    current = (current as Error & { inner?: unknown }).inner;
  }
  return false;
}

/** Explains a failed save. Nothing is stored when one of these is shown. */
export function describeError(error: unknown): string {
  if (error instanceof UserError) return error.message;
  if (hasName(error, "QuotaExceededError")) {
    return "Not saved: this device has run out of storage space for Page Days. Free some space, then try again.";
  }
  return "Not saved: Page Days couldn’t write to its database. Try again. If this keeps happening, close the app and reopen it.";
}
