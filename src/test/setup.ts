import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { deleteAllData } from "../db/actions";

beforeEach(async () => {
  await deleteAllData();
  localStorage.clear();
  window.location.hash = "";
});

afterEach(() => {
  cleanup();
});
