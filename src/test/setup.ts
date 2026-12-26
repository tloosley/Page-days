import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { deleteAllData } from "../db/actions";

// Browser features that jsdom does not implement.
Object.assign(window, {
  scrollTo: () => undefined,
  matchMedia: (query: string) =>
    Object.assign(new EventTarget(), { matches: false, media: query }),
});
Object.assign(HTMLDialogElement.prototype, {
  showModal(this: HTMLDialogElement) {
    this.open = true;
  },
  close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  },
});

beforeEach(async () => {
  await deleteAllData();
  localStorage.clear();
  window.location.hash = "";
});

afterEach(() => {
  cleanup();
});
