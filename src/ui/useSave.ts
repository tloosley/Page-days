import { useRef, useState } from "react";
import { describeError } from "../db/errors";

/**
 * Runs a save once at a time. On failure it returns null and sets `error`, and the
 * form stays open with everything the reader typed.
 */
export function useSave() {
  const running = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run<T>(action: () => Promise<T>): Promise<T | null> {
    if (running.current) return null;
    running.current = true;
    setSaving(true);
    setError(null);
    try {
      return await action();
    } catch (cause) {
      setError(describeError(cause));
      return null;
    } finally {
      running.current = false;
      setSaving(false);
    }
  }

  return { saving, error, run };
}
