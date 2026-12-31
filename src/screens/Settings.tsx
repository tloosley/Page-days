import { useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  deleteAllData,
  exportBackup,
  importBackup,
  setBookGoal,
  setDailyGoal,
  updateSettings,
} from "../db/actions";
import { UserError } from "../db/errors";
import { parseBackup, summarise, type BackupFile, type BackupSummary } from "../domain/backup";
import { dateParts, formatDate, toLocalDate } from "../domain/dates";
import { bookGoalFor, goalOn } from "../domain/goals";
import { countPassages } from "../domain/passages";
import { readingLogCsv } from "../domain/readingLog";
import { count, parseWholeNumber } from "../domain/text";
import type { Theme } from "../domain/types";
import { applyUpdate, checkForUpdate, useUpdateReady, type UpdateCheck } from "../pwa";
import { useAppData } from "../ui/AppData";
import { Field, FormError, NumberInput, Segmented, TextInput } from "../ui/fields";
import { useFormGuard, useFormOpen } from "../ui/formGuard";
import { Page } from "../ui/Page";
import { saveFile } from "../ui/saveFile";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { useSave } from "../ui/useSave";

export function SettingsScreen() {
  return (
    <Page title="Settings" back={{ to: "/", label: "Back to Today" }}>
      <div className="space-y-6">
        <Goals />
        <Appearance />
        <QuotesAndThoughts />
        <Backup />
        <Spreadsheet />
        <Updates />
        <DeleteEverything />
        <About />
      </div>
    </Page>
  );
}

function About() {
  return (
    <footer className="flex flex-col items-center gap-1 pt-2 text-center text-sm text-muted">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={48} height={48} className="rounded-xl border border-line" />
      <p className="font-semibold text-ink">Page Days</p>
      <p>
        v{__APP_VERSION__}
        {__APP_DATE__ && ` · Released ${formatDate(__APP_DATE__)}`}
      </p>
      <p>Works offline. Your reading stays on this device.</p>
    </footer>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card space-y-4">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function optionalPages(text: string): number | undefined {
  const pages = parseWholeNumber(text);
  if (text.trim() && !pages) {
    throw new UserError("Enter a whole number of pages, 1 or more, or leave it empty.");
  }
  return pages ?? undefined;
}

function Goals() {
  const { goals, settings, today } = useAppData();
  return (
    <Section title="Goals">
      <GoalForm
        label="Pages a day"
        hint="This sets the shades of your grid. A new goal starts today, and earlier days keep the goal they had."
        saved={String(goalOn(goals, today))}
        onSave={async (text) => {
          const pages = parseWholeNumber(text);
          if (!pages) throw new UserError("Enter a whole number of pages, 1 or more.");
          await setDailyGoal(pages);
        }}
      />
      <GoalForm
        label="Pages a week (optional)"
        hint="Weeks start on Monday. Leave this empty for no goal."
        saved={String(settings.weeklyPages ?? "")}
        onSave={async (text) => updateSettings({ weeklyPages: optionalPages(text) })}
      />
      <GoalForm
        label="Pages a month (optional)"
        hint="Leave this empty for no goal."
        saved={String(settings.monthlyPages ?? "")}
        onSave={async (text) => updateSettings({ monthlyPages: optionalPages(text) })}
      />
      <GoalForm
        label="Books a year (optional)"
        hint="Leave this empty for no goal. Past years keep the goal they had."
        saved={String(bookGoalFor(settings.bookGoals, dateParts(today).year) ?? "")}
        onSave={async (text) => {
          const books = parseWholeNumber(text);
          if (text.trim() && !books) {
            throw new UserError("Enter a whole number of books, 1 or more, or leave it empty.");
          }
          await setBookGoal(books ?? undefined);
        }}
      />
    </Section>
  );
}

function GoalForm({
  label,
  hint,
  saved,
  onSave,
}: {
  label: string;
  hint: string;
  saved: string;
  onSave: (text: string) => Promise<void>;
}) {
  const toast = useToast();
  const { saving, error, run } = useSave();
  // Null while the field shows the saved value.
  const [draft, setDraft] = useState<string | null>(null);
  const dirty = draft !== null && draft !== saved;
  useFormGuard(dirty);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const done = await run(async () => {
      await onSave(draft ?? saved);
      return true;
    });
    if (!done) return;
    setDraft(null);
    toast({ message: "Goal saved." });
  }

  return (
    <form noValidate className="space-y-2" onSubmit={(event) => void submit(event)}>
      <Field label={label} hint={hint}>
        {(props) => (
          <div className="flex gap-2">
            <NumberInput {...props} value={draft ?? saved} onChange={setDraft} />
            <button
              type="submit"
              className="btn btn-secondary shrink-0"
              aria-label={`Save ${label}`}
              disabled={saving}
            >
              Save
            </button>
          </div>
        )}
      </Field>
      <FormError message={error} />
    </form>
  );
}

function Appearance() {
  const { settings } = useAppData();
  const { error, run } = useSave();
  return (
    <Section title="Appearance">
      <Segmented<Theme>
        legend="Theme"
        value={settings.theme}
        onChange={(theme) => void run(() => updateSettings({ theme }))}
        options={[
          { value: "system", label: "System" },
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
        ]}
      />
      <FormError message={error} />
    </Section>
  );
}

function QuotesAndThoughts() {
  const { settings, passages } = useAppData();
  const { error, run } = useSave();
  const shown = settings.showPassages ?? false;
  return (
    <Section title="Quotes and thoughts">
      <div>
        <label className="flex min-h-11 items-center gap-3 font-medium">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-accent"
            aria-describedby="passages-hint"
            checked={shown}
            onChange={(event) => {
              const showPassages = event.target.checked;
              void run(() => updateSettings({ showPassages }));
            }}
          />
          Keep quotes and thoughts
        </label>
        <p id="passages-hint" className="text-sm text-muted">
          Adds a place on each book’s page for quotes from it and thoughts about it, and a way to
          search them from your library.
        </p>
      </div>
      {passages.length > 0 && (
        <p>
          {shown
            ? `Turning this off hides your ${countPassages(passages.length)}, but doesn’t delete anything.`
            : `You have ${countPassages(passages.length)} saved. Hidden items are not deleted, and are still included in backups.`}
        </p>
      )}
      <FormError message={error} />
    </Section>
  );
}

function Backup() {
  const { settings, today } = useAppData();
  const toast = useToast();
  const { saving, error, run } = useSave();
  const picker = useRef<HTMLInputElement>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);

  async function exportData() {
    const file = await run(exportBackup);
    if (!file) return;
    const json = new File([JSON.stringify(file, null, 2)], `page-days-${today}.json`, {
      type: "application/json",
    });
    const outcome = await run(() => saveFile(json));
    if (outcome === "saved") await recordBackup(file.exportedAt);
    if (outcome === "unconfirmed") setUnconfirmed(file.exportedAt);
  }

  /** Only a file that is known to be saved counts, because this quiets the reminder. */
  async function recordBackup(exportedAt: string) {
    const done = await run(async () => {
      await updateSettings({ lastBackupAt: exportedAt });
      return true;
    });
    if (!done) return;
    setUnconfirmed(null);
    toast({ message: "Backup exported." });
  }

  async function readFile(file: File | undefined) {
    if (!file) return;
    setPending(null);
    try {
      const parsed = parseBackup(await file.text(), today);
      setProblems(parsed.ok ? [] : parsed.errors);
      if (parsed.ok) setPending(parsed.backup);
    } catch {
      setProblems(["The file could not be read."]);
    }
  }

  return (
    <Section title="Backup">
      <p>
        Your books are stored only on this device. Export a backup now and then, and keep it
        somewhere safe.
      </p>
      <p className="text-muted">
        {settings.lastBackupAt
          ? `Last backup: ${formatDate(toLocalDate(new Date(settings.lastBackupAt)))}`
          : "No backup yet"}
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          className="btn btn-primary flex-1"
          disabled={saving}
          onClick={() => void exportData()}
        >
          Export backup
        </button>
        <button
          type="button"
          className="btn btn-secondary flex-1"
          onClick={() => picker.current?.click()}
        >
          Import backup
        </button>
      </div>
      <input
        ref={picker}
        type="file"
        accept=".json,application/json"
        aria-label="Backup file"
        hidden
        onChange={(event) => {
          void readFile(event.target.files?.[0]);
          // Lets the same file be chosen again after it has been corrected.
          event.target.value = "";
        }}
      />
      <FormError message={error} />
      <div role="alert">
        {problems.length > 0 && (
          <div className="rounded-lg border border-danger px-3 py-2 text-danger">
            <p>This file can’t be imported. Your data has not been changed.</p>
            <ul className="mt-1 list-disc pl-5 text-sm">
              {problems.slice(0, 5).map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
            {problems.length > 5 && (
              <p className="mt-1 text-sm">And {count(problems.length - 5, "more problem")}.</p>
            )}
          </div>
        )}
      </div>
      {unconfirmed && (
        <Sheet title="Did the backup save?" onClose={() => setUnconfirmed(null)}>
          <div className="space-y-4">
            <p>
              Page Days can’t tell whether your iPhone or iPad saved the file. Look for it in the
              Files app, usually under Downloads.
            </p>
            <FormError message={error} />
            <div className="flex gap-3">
              <button
                type="button"
                className="btn btn-secondary flex-1"
                onClick={() => setUnconfirmed(null)}
              >
                It didn’t save
              </button>
              <button
                type="button"
                className="btn btn-primary flex-1"
                disabled={saving}
                onClick={() => void recordBackup(unconfirmed)}
              >
                It’s saved
              </button>
            </div>
          </div>
        </Sheet>
      )}
      {pending && <ImportSheet backup={pending} onClose={() => setPending(null)} />}
    </Section>
  );
}

function Spreadsheet() {
  const { books, sessions, sessionsByBook, today } = useAppData();
  const toast = useToast();
  const { saving, error, run } = useSave();

  async function exportLog() {
    const file = new File([readingLogCsv(books, sessionsByBook)], `page-days-reading-log-${today}.csv`, {
      type: "text/csv",
    });
    const outcome = await run(() => saveFile(file));
    if (outcome === "saved") toast({ message: "Reading log exported." });
    if (outcome === "unconfirmed") {
      toast({ message: "Look for the file in the Files app, usually under Downloads." });
    }
  }

  return (
    <Section title="Spreadsheet">
      {sessions.length === 0 ? (
        <p>Once you’ve logged some pages, you can export them here to open in Numbers or Excel.</p>
      ) : (
        <>
          <p>
            Export your reading log to open in Numbers or Excel, with a row for each time you logged
            pages. It can’t be imported again, so it doesn’t replace a backup.
          </p>
          <button
            type="button"
            className="btn btn-secondary w-full"
            disabled={saving}
            onClick={() => void exportLog()}
          >
            Export reading log
          </button>
        </>
      )}
      <FormError message={error} />
    </Section>
  );
}

function describe(summary: BackupSummary): string {
  const totals = `${count(summary.books, "book")}, ${count(summary.sessions, "reading session")} and ${count(summary.pages, "page")}`;
  return summary.firstDate && summary.lastDate
    ? `${totals}, from ${formatDate(summary.firstDate)} to ${formatDate(summary.lastDate)}`
    : totals;
}

function ImportSheet({ backup, onClose }: { backup: BackupFile; onClose: () => void }) {
  const current = useAppData();
  const toast = useToast();
  const { saving, error, run } = useSave();
  const incoming = summarise(backup.data);
  const present = summarise(current);
  // Worth showing as 0 on one side when the other has some.
  const extras = (summary: BackupSummary) =>
    [
      incoming.passages + present.passages > 0 && countPassages(summary.passages),
      incoming.words + present.words > 0 && count(summary.words, "new word"),
      incoming.challenges + present.challenges > 0 && count(summary.challenges, "challenge"),
    ]
      .filter(Boolean)
      .join(", ");

  async function confirm() {
    const done = await run(async () => {
      await importBackup(backup);
      return true;
    });
    if (!done) return;
    onClose();
    toast({ message: "Backup imported." });
  }

  return (
    <Sheet title="Replace all data?" onClose={onClose}>
      <div className="space-y-4">
        <dl className="space-y-3">
          <div>
            <dt className="font-medium">
              In the backup from {formatDate(toLocalDate(new Date(backup.exportedAt)))}
            </dt>
            <dd>{describe(incoming)}</dd>
            {extras(incoming) && <dd>{extras(incoming)}</dd>}
          </div>
          <div>
            <dt className="font-medium">On this device now</dt>
            <dd>{describe(present)}</dd>
            {extras(present) && <dd>{extras(present)}</dd>}
          </div>
        </dl>
        <p>
          Importing replaces everything on this device, including goals and settings. You can’t undo
          this.
        </p>
        <FormError message={error} />
        <div className="flex gap-3">
          <button type="button" className="btn btn-secondary flex-1" onClick={onClose} data-autofocus>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger flex-1"
            disabled={saving}
            onClick={() => void confirm()}
          >
            Replace all data
          </button>
        </div>
      </div>
    </Sheet>
  );
}

const CHECK_MESSAGES: Record<UpdateCheck, string> = {
  ready: "",
  latest: "You have the latest version.",
  failed: "Couldn’t check for updates. Connect to the internet and try again.",
};

function Updates() {
  const ready = useUpdateReady();
  const formOpen = useFormOpen();
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<UpdateCheck>("ready");

  async function check() {
    setChecking(true);
    setResult(await checkForUpdate());
    setChecking(false);
  }

  return (
    <Section title="App updates">
      <p>
        {ready
          ? "A new version is ready. Your books and settings stay as they are."
          : "Page Days looks for new versions when you open it. You can also check now."}
      </p>
      {ready && formOpen && <p>Save the goal you’re changing first.</p>}
      <button
        type="button"
        className={`btn w-full ${ready ? "btn-primary" : "btn-secondary"}`}
        disabled={ready ? formOpen : checking}
        onClick={() => (ready ? applyUpdate() : void check())}
      >
        {ready ? "Refresh to update" : checking ? "Checking…" : "Check for updates"}
      </button>
      <p role="status" className="text-muted empty:hidden">
        {!checking && !ready && CHECK_MESSAGES[result]}
      </p>
    </Section>
  );
}

const CONFIRMATION = "DELETE";

function DeleteEverything() {
  const { passages, words, challenges } = useAppData();
  const [open, setOpen] = useState(false);
  return (
    <Section title="Delete all data">
      <p>
        This removes every book, reading session,{passages.length > 0 && " quote, thought,"}
        {words.length > 0 && " new word,"}
        {challenges.length > 0 && " challenge,"} goal and
        setting from this device.
      </p>
      <button type="button" className="btn btn-danger w-full" onClick={() => setOpen(true)}>
        Delete all data
      </button>
      {open && <DeleteSheet onClose={() => setOpen(false)} />}
    </Section>
  );
}

function DeleteSheet({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const { saving, error, run } = useSave();
  const [typed, setTyped] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const done = await run(async () => {
      if (typed.trim().toUpperCase() !== CONFIRMATION) {
        throw new UserError(`Type ${CONFIRMATION} to confirm.`);
      }
      await deleteAllData();
      return true;
    });
    if (!done) return;
    onClose();
    toast({ message: "All data deleted." });
  }

  return (
    <Sheet title="Delete all data?" onClose={onClose}>
      <form noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
        <p>You can’t undo this. If you might want your reading history again, export a backup first.</p>
        <Field label={`Type ${CONFIRMATION} to confirm`}>
          {(props) => (
            <TextInput
              {...props}
              data-autofocus
              autoCapitalize="characters"
              spellCheck={false}
              value={typed}
              onChange={setTyped}
            />
          )}
        </Field>
        <FormError message={error} />
        <div className="flex gap-3">
          <button type="button" className="btn btn-secondary flex-1" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-danger flex-1" disabled={saving}>
            Delete everything
          </button>
        </div>
      </form>
    </Sheet>
  );
}
