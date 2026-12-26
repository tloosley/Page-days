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
- `src/screens/`: Today, Library, a book's page, Stats and Settings

## Deployment

`.github/workflows/deploy.yml` runs type checking, lint, tests and the build on every push. On the default branch it then deploys to GitHub Pages.

To set it up once:

1. On GitHub, open the repository's **Settings**, then **Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to the default branch, or open **Actions**, choose **Check and deploy** and select **Run workflow**.

The site appears at `https://<user>.github.io/<repo>/`. The build takes `<repo>` from the GitHub Actions environment, so nothing needs changing if you rename or fork the repository. Browsers store data by site address, not path, but the installed app is tied to its path. Export a backup before renaming.

When you deploy a new version, open copies of the app show "Refresh to update". They never reload by themselves.

## Installing on a phone

**iPhone or iPad:** open the site in Safari, tap Share, then **Add to Home Screen**. Do this before adding books, because the Home Screen app keeps its data separate from Safari.

**Android:** open the site in Chrome, tap the ⋮ menu, then **Add to Home screen** or **Install app**.

Open the app once with a connection. After that it works offline.

## Backup

Your data exists only in the browser or app where you entered it. Clearing the site's data or losing the phone loses it, so export regularly.

- **Export:** Settings, then **Export backup**. This saves a JSON file. On iPhone and iPad it opens the share sheet, where you can choose **Save to Files**.
- **Import:** Settings, then **Import backup**. The whole file is checked first, and you see a summary before anything changes. Importing replaces everything on the device; it does not merge.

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
- Undo is offered for 8 seconds, and the countdown pauses while you point at or focus the message. It refuses to run if the record has changed since.

**Screens**

- Both bar charts cover the current calendar year.
- The bars are horizontal, so that every value fits beside its bar at 320 px.
- In the grid, today has an outline inside its square and the selected day has one outside. Home and End jump to the oldest and newest day.
- Dismissing the backup reminder hides it for 7 days. Dismissing the install instructions hides them for good on that device. These choices, and a copy of the theme that avoids a flash on opening, are in `localStorage`, not in the database or backups.
- Install instructions appear only on iOS and Android.

**Backups**

- Imported dates can be up to one day ahead, because a backup may come from a time zone further east.
- The exported file records its own export time as the last backup, so importing it restores that date.

**Tooling**

- TypeScript stays on 6.0, because the current `typescript-eslint` does not support version 7.
