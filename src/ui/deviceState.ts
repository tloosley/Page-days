/**
 * Small bits of per-device interface state, such as which notices were dismissed.
 * They are not reading data, so they live outside the database and its backups.
 */
const PREFIX = "page-days:";

export type DeviceKey =
  | "theme"
  | "install-dismissed"
  | "backup-reminder-dismissed-on"
  | "library-sort"
  | "library-show";

export function readDeviceState(key: DeviceKey): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null; // Storage is blocked; the notice simply shows again.
  }
}

export function writeDeviceState(key: DeviceKey, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // As above.
  }
}
