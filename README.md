# Page-days

Page Days is a reading tracker for your phone. Its centrepiece is a grid with one square per day, shaded by how many pages you read. It is an installable web app that works offline and keeps everything on your device: there is no account, server or analytics.

## Local setup

You need Node.js 22.22 or later.

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run typecheck` | Checks types |
| `npm run lint` | Runs ESLint |
| `npm test` | Runs the tests, in UK time |
| `npm run build` | Checks types, then builds to `dist/` |
| `npm run preview` | Serves the production build, including the service worker |

The service worker runs only in production builds, so use `build` and `preview` to try the app offline.

### Where things are

- `src/domain/`: the rules (dates, goals, streaks, progress, stats, backup format), with no React or database code
- `src/db/`: the database and every write to it
- `src/ui/`: shared components
- `src/screens/`: Today, Library, a book's page, Stats, a year's page, Quotes and thoughts, and Settings

## Deployment

`.github/workflows/deploy.yml` runs type checking, lint, tests and the build on every push. On the default branch it then deploys to GitHub Pages.

To set it up once:

1. On GitHub, open the repository's **Settings**, then **Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to the default branch, or open **Actions**, choose **Check and deploy** and select **Run workflow**.

The site appears at `https://<user>.github.io/<repo>/`. The build takes `<repo>` from the GitHub Actions environment, so nothing needs changing if you rename or fork the repository. Browsers store data by site address, not path, but the installed app is tied to its path. Export a backup before renaming.

When you deploy a new version, open copies of the app show "Refresh to update". They look for one when opened, and when you return to them after 10 minutes or more. **Check for updates** in Settings looks straight away. They never reload by themselves.

## Installing on a phone

**iPhone or iPad:** open the site in Safari, tap Share, then **Add to Home Screen**. Do this before adding books, because the Home Screen app keeps its data separate from Safari.

**Android:** open the site in Chrome, tap the ⋮ menu, then **Add to Home screen** or **Install app**.

Open the app once with a connection. After that it works offline.

## Backup

Your data exists only in the browser or app where you entered it. Clearing the site's data or losing the phone loses it, so export regularly.

- **Export:** Settings, then **Export backup**. This saves a JSON file. On iPhone and iPad it opens the share sheet, where you can choose **Save to Files**.
- **Import:** Settings, then **Import backup**. The whole file is checked first, and you see a summary before anything changes. Importing replaces everything on the device; it does not merge.

Backups include quotes and thoughts, even when they are turned off. Files exported before that feature existed still import. Importing one removes any quotes and thoughts on the device, as it replaces everything, and the summary shows how many you have.

To move to a new phone, or from Safari to the Home Screen app, export from the old one and import into the new one.

Today shows a reminder if you have data and no backup in the last 30 days.

## Decisions

Where the specification left a gap, the app does the following.

**Books**

- You can mark a book as finished before its last page, for example to skip an index. Correcting its entries then leaves it finished. A book that was on its last page goes back to Reading if a correction leaves it short.
- You can add books in any status, so past reading can count towards the yearly goal.
- "Read again" copies the title, author, total pages and colour, and starts from page 0. The status is Reading. The rating and notes stay with the first reading.
- You can't log pages against a finished or abandoned book until you change its status.
- A book's start date moves back if you log or move an entry to before it. If you then correct or delete that entry, it moves to the first entry left.
- A finish date can't be before the last entry. Moving an entry later than it moves the finish date too.
- On iPhone and iPad, if the share sheet fails, the app starts a download and asks whether the file saved. Only a "yes" counts as a backup.

**Entries and goals**

- Entries can't be dated before 2000. A mistyped year would otherwise make the grid centuries long.
- If you change the goal on the day you first set it, and already have entries for earlier days, the old goal is kept for those days so that they are not recoloured.
- On a past date you can enter the page you had reached. If the book has a later entry, those pages were counted on that day by mistake, so they move out of the next entry and every later position stays the same. The next entry keeps at least 1 page, and no other entry changes. "Pages read" on a past date only adds pages.
- Between midnight and 4 am, "Log reading" asks whether you mean last night or today. It starts on last night if yesterday has no pages yet.
- Once you type in the log sheet, its date stays put, even past midnight. An untouched sheet follows today.
- Undo is offered for 8 seconds, and the countdown pauses while you point at or focus the message. It refuses to run if the record has changed since.

**Quotes and thoughts**

- This is off until you turn it on in Settings. Turning it off hides what you saved but deletes nothing, and backups still include it.
- Deleting a book deletes its quotes and thoughts too. The confirmation says how many, even when the feature is off.
- If you reduce a book's total pages, a quote or thought from a later page keeps its page number. You can still edit its text, but a new page number must fit the book.
- "Read again" leaves quotes and thoughts with the first reading.

**Your year**

- Each year has its own page, opened from Stats. The years run from the first with an entry or a finished book to the current one, and a year in between with nothing in it says so.
- A streak that runs over New Year, or over the edge of the chosen month, counts only the days inside it.
- Choosing a month hides the month chart, and the grid still shows the whole year, moved to that month. A year with finished books but no logged pages shows neither.
- The grid on a year's page is only for looking at. To see or change a day, use Today.
- The yearly book goal appears only for the current year, because past goals are not kept.

**Screens**

- Today shows up to 3 books you are reading, the most recently read first, and links to the rest.
- Beside the streak, Today shows how many of the last 28 days you read on, or since your first entry if that is sooner. It appears after 3 days, and today counts only once it has pages.
- Both bar charts on Stats cover the current calendar year.
- The bars are horizontal, so that every value fits beside its bar at 320 px.
- In the grid, today has an outline inside its square and the selected day has one outside. Home and End jump to the oldest and newest day.
- Dismissing the backup reminder hides it for 7 days. Dismissing the install instructions hides them for good on that device. These choices, and a copy of the theme that avoids a flash on opening, are in `localStorage`, not in the database or backups.
- Install instructions appear only on iOS and Android.

**Backups**

- Imported dates can be up to one day ahead, because a backup may come from a time zone further east.
- Backup files are now version 2. A copy of the app from before quotes and thoughts can't read them, so update the app before importing.
- The exported file records its own export time as the last backup, so importing it restores that date.

**Tooling**

- TypeScript stays on 6.0, because the current `typescript-eslint` does not support version 7.
