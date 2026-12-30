# Colorado Rental Compliance Desk

A small local web app for independent Colorado landlords and small property managers. It helps you
prepare the notices and track the deadlines that come with two laws taking effect on January 1, 2027:

- **HB26-1196**: rental applications must disclose the data checked, the general factors considered
  and the third-party screening service used.
- **SB 26-189**: when an automated tool is used in a housing decision, applicants get notices, answers
  to their questions, and a human review on request.

> **Not legal advice.** This is a demo built on simplified summaries of the law. No lawyer has
> reviewed it, and it may be incomplete or wrong. Check the sources below and talk to a Colorado
> attorney before relying on it.

## Features

- **Overview**: counts of overdue and due-soon deadlines and pending applications, and a list of what
  needs attention with one-click actions.
- **Applications**: create and edit applications. Fictional sample data is loaded on first run, and
  can be removed without touching applications you added.
- **Three printable documents**: the HB26-1196 application disclosure, the SB 26-189 automated-tool
  notice, and the SB 26-189 adverse-outcome notice with its due date. Each prints on one page.
- **Response clocks**: days remaining and status (upcoming, due soon, overdue, stopped, done) for
  each deadline, with a place to record when you responded.
- **Decision records**: a timestamped log you can search and filter, with keep-until dates. Export it
  as JSON or CSV, and import a JSON export to restore it.
- **One rules file**: every day count, date, penalty and source link is in `rules.config.ts`.

There is no server, account or API key. The app makes no network requests.

## Run it

You need Node.js 22.12 or newer.

```sh
npm install
npm run dev      # start locally, then open the printed URL
npm test         # run the unit tests once
npm run build    # type-check and build to dist/
npm run preview  # serve the built app locally
```

pnpm works too: `pnpm install`, `pnpm dev`, and so on.

## Where your data lives

Records are stored in your browser's local storage, unencrypted, on this computer only. Clearing site
data or switching browsers loses them. Records may need to be kept for years, so export them regularly
and store the files somewhere safe. **Records > Import JSON** restores an export. It replaces everything
stored in the browser; it does not merge.

Use a label such as a unit number or initials instead of an applicant's full name.

## Project structure

```
rules.config.ts        All legal rules, the disclaimer and source links
index.html
src/
  main.ts              Routing, actions and event handling
  styles.css           Screen and print styles
  lib/                 Pure logic, no DOM
    dates.ts           Date-only arithmetic on YYYY-MM-DD strings
    deadlines.ts       Clocks, statuses and retention
    attention.ts       What needs attention, most urgent first
    documents.ts       Content of the three documents
    records.ts         Saving, validation, length limits and the log
    export.ts          JSON and CSV
    import.ts          Checks and reads a JSON export
    seed.ts            Fictional sample data
    types.ts
  ui/                  HTML rendering and local storage
    pages/
tests/                 Vitest unit tests
```

## The rules config

`rules.config.ts` is the only place legal values are defined. The clocks, documents and rules page all
read from it, so changing `clocks.adverseNotice.days` updates everything.

How the app interprets the rules:

- Deadlines are calendar days. The start date is day 0, and the due date itself is still on time.
- Weekends and holidays do not move a deadline.
- Both human-review deadlines count from the date the request was received.
- The SB 26-189 clocks run only when an automated tool was used.
- Decisions made before the effective date still show clocks, marked "Practice".
- Changing a decision to Approved stops its open human-review clocks. They stay visible as "Stopped",
  the log notes it, and they run again if the decision is reversed. This is an app choice, not a rule
  from the law.
- A decision on February 29 is kept until February 28 when the final year is not a leap year.

Each application tracks one set of questions and one review request. Recording a second one means
changing the first date; the log keeps both.

## Sources

- [Colorado Division of Real Estate: SB26-189 summary](https://dre.colorado.gov/sb26-189-summary)
- [Entrata: Colorado's new AI law](https://www.entrata.com/blog/colorados-new-ai-law-what-property-managers-must-do-before-january-1-2027)
- [CaseLense: Colorado tenant screening law 2027](https://caselense.com/colorado-tenant-screening-law-2027-renter-landlord-guide/)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Syncore Technology JSC
