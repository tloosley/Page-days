import { useEffect } from "react";
import type { Theme } from "../domain/types";
import { writeDeviceState } from "./deviceState";

/** Applies the theme, and follows the system while "system" is chosen. */
export function useApplyTheme(theme: Theme): void {
  useEffect(() => {
    // index.html reads this copy to avoid a flash before the database opens.
    writeDeviceState("theme", theme);
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && systemDark.matches);
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute("content", dark ? "#1a1815" : "#faf7f2");
    };
    apply();
    systemDark.addEventListener("change", apply);
    return () => systemDark.removeEventListener("change", apply);
  }, [theme]);
}
