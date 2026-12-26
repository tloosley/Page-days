import { useEffect, useState } from "react";
import { toLocalDate } from "../domain/dates";
import type { LocalDate } from "../domain/types";

/** Today's date, which moves on at midnight and when the app is reopened. */
export function useToday(): LocalDate {
  const [today, setToday] = useState(() => toLocalDate(new Date()));
  useEffect(() => {
    const update = () => setToday(toLocalDate(new Date()));
    const timer = setInterval(update, 15_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return today;
}
