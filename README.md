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
- `src/screens/`: Today, Library, a book's page, Stats, a year's page, Compare years, Challenges, New words, Quotes and thoughts, and Settings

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

Backups include quotes and thoughts, even when they are turned off, and new words and challenges. Files exported before those features existed still import. Importing one removes any of them on the device, as it replaces everything, and the summary shows how many you have.

To move to a new phone, or from Safari to the Home Screen app, export from the old one and import into the new one.

Today shows a reminder if you have data and no backup in the last 30 days.

## Decisions

Where the specification left a gap, the app does the following.

**Books**

- You can mark a book as finished before its last page, for example to skip an index. Correcting its entries then leaves it finished. A book that was on its last page goes back to Reading if a correction leaves it short.
- You can add books in any status, so past reading can count towards the yearly goal.
- "Read again" is offered for finished and abandoned books. It copies the title, author, total pages and colour, and starts from page 0. The status is Reading. The rating and notes stay with the first reading.
- You can't log pages against a finished or abandoned book until you change its status.
- Ratings go from 1 to 5 in half stars. Tapping a star gives a whole number, and **½** adds the half.
- When a book is finished, it closes and joins the year's books on a shelf. This also happens for a book finished before its last page. If the device asks for reduced motion, the same picture appears without moving.
- A book's start date moves back if you log or move an entry to before it. If you then correct or delete that entry, it moves to the first entry left.
- A finish date can't be before the last entry. Moving an entry later than it moves the finish date too.
- On iPhone and iPad, if the share sheet fails, the app starts a download and asks whether the file saved. Only a "yes" counts as a backup.

**Entries and goals**

- The weekly and monthly goals are optional and appear on Today. The daily goal always applies, because it sets the shades of the grid. Weeks start on Monday. Only the current week and month are measured, so past goals are not kept.
- Entries can't be dated before 2000. A mistyped year would otherwise make the grid centuries long.
- If you change the goal on the day you first set it, and already have entries for earlier days, the old goal is kept for those days so that they are not recoloured.
- On a past date you can enter the page you had reached. If the book has a later entry, those pages were counted on that day by mistake, so they move out of the next entry and every later position stays the same. The next entry keeps at least 1 page, and no other entry changes. "Pages read" on a past date only adds pages.
- An entry can be corrected by the page it reached. The next entry takes the difference, so later page numbers stay the same. Correcting "Pages read" instead changes that entry alone, and later page numbers move with it.
- If you change only an entry's date, it keeps its pages.
- "I finished the book" fills in the last page unless you have typed a number. It isn't offered for a date before a later entry.
- "Log reading" starts on the most recently read book that is in Reading and not yet on its last page.
- The estimated finish uses up to 14 days, counted from the start date. For a book that began part-way through, they count from the first entry, because the earlier days were never logged.
- Between midnight and 4 am, "Log reading" asks whether you mean last night or today. It starts on last night if yesterday has no pages yet.
- Once you type in the log sheet, its date stays put, even past midnight. An untouched sheet follows today.
- Undo is offered for 8 seconds, and the countdown pauses while you point at or focus the message. It refuses to run if the record has changed since.

**Quotes and thoughts**

- This is off until you turn it on in Settings. Turning it off hides what you saved but deletes nothing, and backups still include it.
- Deleting a book deletes its quotes and thoughts too. The confirmation says how many, even when the feature is off.
- If you reduce a book's total pages, a quote or thought from a later page keeps its page number. You can still edit its text, but a new page number must fit the book.
- "Read again" leaves quotes and thoughts with the first reading.

**New words**

- There is no dictionary, because the app looks nothing up online. You type the meaning, and can add it later.
- New words appears in Library once you have saved one.
- "Test yourself" covers every word with a meaning, in a random order. A word you didn't know comes round again. Results are not kept.
- Deleting a book deletes its words too, and the confirmation says how many.

**Challenges**

- A challenge has no end date, so put one in its name if you want one. A book counts once it is finished, whenever that was, and stops counting if you reopen it.
- A book can count towards several challenges. Deleting a book takes it out of them, and deleting a challenge leaves its books alone.

**Your year**

- Each year has its own page, opened from Stats. The years run from the first with an entry or a finished book to the current one, and a year in between with nothing in it says so.
- A streak that runs over New Year, or over the edge of the chosen month, counts only the days inside it.
- Choosing a month hides the month chart, and the grid still shows the whole year, moved to that month. A year with finished books but no logged pages shows neither.
- Compare years starts with last year and this year. While one of the two is unfinished, it also compares the pages read up to today's date in each.
- The grid on a year's page is only for looking at. To see or change a day, use Today.
- A yearly book goal applies from the year you set it until you change it, and past years keep the goal they had. A goal saved before the app kept its year counts from 2026, when the app first came out.

**Screens**

- Library stands the books you are reading, and those you have finished, on shelves. Longer books have thicker spines. Books in other statuses, and all search results, are lists, because a spine has no room for dates and ratings.
- Today shows up to 3 books you are reading, the most recently read first, and links to the rest.
- Beside the streak, Today shows how many of the last 28 days you read on, or since your first entry if that is sooner. It appears after 3 days, and today counts only once it has pages.
- The reading journey on Stats counts every page ever logged. A page is a mile until you choose another length, and the paper page is 19.8 cm, the height of a standard British paperback. A comparison says "about the same as" within 5%. Distances between cities are straight lines between their centres.
- A book's page graphs its reading on each day from the first entry to the last, or to today while it is being read. It shows either the pages read each day, or how far through the book each day ended, from 0 to 100%. A book that began part-way through starts from that point.
- Stats opens with four headline figures. The rest are behind "Show more stats", which is closed each time you arrive.
- Both bar charts on Stats cover the current calendar year.
- The bars are horizontal, so that every value fits beside its bar at 320 px.
- In the grid, today has an outline inside its square and the selected day has one outside. Home and End jump to the oldest and newest day.
- Library sorts within each status. "Recent" goes by the last entry, or by finish date for finished books. Titles ignore a leading "The", "A" or "An". Authors go by the last word of their name, and books with no author come last. The sort and the rating filter are remembered on the device.
- The version at the bottom of Settings is "1.0." and the number of the latest merged pull request, with the date of the commit. The deploy workflow fetches the full history for this. Squash-merged pull requests are not counted.
- Dismissing the backup reminder hides it for 7 days. Dismissing the install instructions hides them for good on that device. These choices, and a copy of the theme that avoids a flash on opening, are in `localStorage`, not in the database or backups.
- Install instructions appear only on iOS and Android.

**Backups**

- Imported dates can be up to one day ahead, because a backup may come from a time zone further east.
- Backup files are now version 4, which added new words and challenges. Version 3 added half stars and yearly goals with their year. The app still reads versions 1 to 3. An older copy of the app can't read version 4, so update it before importing.
- The length of a page in the reading journey is in backups. It was added without a new version, because copies of the app that don't know it ignore it.
- The spreadsheet export is a CSV file with a row for each entry. It leaves out books with no entries, can't be imported, and doesn't count as a backup. Text that a spreadsheet would run as a formula gets a space in front.
- The exported file records its own export time as the last backup, so importing it restores that date.

**Tooling**

- TypeScript stays on 6.0, because the current `typescript-eslint` does not support version 7.
