import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

/** Stands in for the browser's new service worker while it downloads. */
class FakeWorker extends EventTarget {
  state = "installing";
  postMessage = vi.fn();
  become(state: string) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
}

const registration = {
  installing: null as FakeWorker | null,
  waiting: null,
  update: vi.fn(),
};
const user = userEvent.setup();

beforeEach(() => {
  registration.installing = null;
  registration.update.mockReset().mockResolvedValue(undefined);
  const container = Object.assign(new EventTarget(), {
    controller: {},
    getRegistration: () => Promise.resolve(registration),
  });
  Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: container });
  window.location.hash = "#/settings";
  render(<App />);
});
afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
});

const check = async () => user.click(await screen.findByRole("button", { name: "Check for updates" }));

describe("checking for updates", () => {
  it("says when this is the latest version", async () => {
    await check();
    expect(await screen.findByText("You have the latest version.")).toBeInTheDocument();
    expect(registration.update).toHaveBeenCalledOnce();
  });

  it("explains a check that fails, and allows another", async () => {
    registration.update.mockRejectedValue(new TypeError("Offline"));
    await check();
    expect(await screen.findByText(/^Couldn’t check for updates\./)).toBeInTheDocument();
    registration.update.mockResolvedValue(undefined);
    await check();
    expect(await screen.findByText("You have the latest version.")).toBeInTheDocument();
  });

  it("does not offer a download that fails part-way", async () => {
    const worker = new FakeWorker();
    registration.update.mockImplementation(() => {
      registration.installing = worker;
      return Promise.resolve();
    });
    await check();
    act(() => worker.become("redundant"));
    expect(await screen.findByText(/^Couldn’t check for updates\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh to update" })).toBeNull();
  });

  // Last, because an update that has been found stays on offer.
  it("offers a new version once it has downloaded, and applies it only when asked", async () => {
    const worker = new FakeWorker();
    registration.update.mockImplementation(() => {
      registration.installing = worker;
      return Promise.resolve();
    });
    await check();
    expect(screen.getByRole("button", { name: "Checking…" })).toBeDisabled();
    act(() => worker.become("installed"));
    // One at the top of the page and one in this section.
    expect(await screen.findAllByRole("button", { name: "Refresh to update" })).toHaveLength(2);

    await user.type(screen.getByLabelText("Pages a day"), "5");
    expect(screen.getByText("Save the goal you’re changing first.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh to update" })).toBeDisabled();
    await user.type(screen.getByLabelText("Pages a day"), "{Backspace}");

    expect(worker.postMessage).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: "Refresh to update" }));
    expect(worker.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
  });
});
