import { isIos } from "./platform";

/**
 * What is known about the file afterwards. "unconfirmed" means a download was started
 * on iOS, which does not say whether anything was saved, so the reader has to check.
 */
export type SaveOutcome = "saved" | "cancelled" | "unconfirmed";

/**
 * Hands a file to the reader.
 *
 * Home Screen apps on iOS handle downloads poorly, so there the share sheet
 * ("Save to Files") is used when it accepts the file.
 */
export async function saveFile(file: File): Promise<SaveOutcome> {
  if (isIos() && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "saved";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Sharing failed for another reason, so fall back to a download.
    }
  }

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return isIos() ? "unconfirmed" : "saved";
}
