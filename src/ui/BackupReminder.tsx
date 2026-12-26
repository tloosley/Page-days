import { useState } from "react";
import { Link } from "react-router";
import { isBackupDue } from "../domain/backup";
import { daysBetween, isLocalDate } from "../domain/dates";
import { useAppData } from "./AppData";
import { readDeviceState, writeDeviceState } from "./deviceState";
import { recoverFocus } from "./focus";
import { DismissibleNotice } from "./Notice";

/** A dismissed reminder comes back after this many days if there is still no backup. */
const SNOOZE_DAYS = 7;

export function BackupReminder() {
  const data = useAppData();
  const [dismissedOn, setDismissedOn] = useState(() => readDeviceState("backup-reminder-dismissed-on"));
  const snoozed = isLocalDate(dismissedOn) && daysBetween(dismissedOn, data.today) < SNOOZE_DAYS;
  if (snoozed || !isBackupDue(data, data.today)) return null;

  function dismiss() {
    writeDeviceState("backup-reminder-dismissed-on", data.today);
    setDismissedOn(data.today);
    recoverFocus();
  }

  return (
    <DismissibleNotice title="Back up your reading" onDismiss={dismiss}>
      <div>
        {data.settings.lastBackupAt
          ? "Your last backup was more than 30 days ago."
          : "Your books are stored only on this device."}
        <Link to="/settings" className="-mb-2 flex min-h-11 items-center font-medium text-accent underline underline-offset-4">
          Export a backup
        </Link>
      </div>
    </DismissibleNotice>
  );
}
