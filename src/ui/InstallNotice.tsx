import { useState } from "react";
import { readDeviceState, writeDeviceState } from "./deviceState";
import { recoverFocus } from "./focus";
import { DismissibleNotice } from "./Notice";
import { isAndroid, isInstalled, isIos } from "./platform";

/** How to install, for phones and tablets that are using the app in a browser. */
export function InstallNotice() {
  const [dismissed, setDismissed] = useState(() => readDeviceState("install-dismissed") !== null);
  const ios = isIos();
  if (dismissed || isInstalled() || (!ios && !isAndroid())) return null;

  function dismiss() {
    writeDeviceState("install-dismissed", "yes");
    setDismissed(true);
    recoverFocus();
  }

  return (
    <DismissibleNotice title="Install Page Days" onDismiss={dismiss}>
      {ios ? (
        <>
          <p>
            In Safari, tap the Share button, then <strong>Add to Home Screen</strong>. If you can’t
            see Share, tap the ••• button first.
          </p>
          <p>
            Install before you add books: on iPhone and iPad, the Home Screen app keeps its data
            separate from Safari.
          </p>
        </>
      ) : (
        <p>
          In Chrome, tap the ⋮ menu, then <strong>Add to Home screen</strong> or{" "}
          <strong>Install app</strong>. It then opens like any other app and works offline.
        </p>
      )}
    </DismissibleNotice>
  );
}
