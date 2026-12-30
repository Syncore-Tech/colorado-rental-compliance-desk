# Contributing

Thanks for helping. Bug reports, fixes and corrections to the rules are all welcome.

## Set up

```sh
npm install
npm run dev
```

Before opening a pull request, make sure both of these pass:

```sh
npm test
npm run build
```

## Changing a legal rule

1. Change the value in `rules.config.ts` only. Don't hard-code day counts, dates or law names elsewhere.
2. Link a source in the pull request, preferably the bill text or a state agency page.
3. Update the affected tests in `tests/deadlines.test.ts`.
4. Describe the rule as a summary. The app must never claim to be legally accurate or complete, and
   the "Not legal advice" disclaimer must stay on every page and document.

## Code guidelines

- Keep `src/lib` free of DOM code so it can be unit tested.
- Handle dates as `YYYY-MM-DD` strings with the helpers in `src/lib/dates.ts`. Avoid local-time `Date`
  arithmetic, which breaks across time zones and daylight saving.
- Build markup with the `html` template tag in `src/ui/html.ts`. It escapes user input.
- Add a test for any change to deadlines, validation or exports.
- Keep it local: no network requests, analytics or API keys.
- Use clearly fictional names and addresses in sample data, tests and screenshots. Never commit real
  applicant information.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/), for example
`fix: count the due date as on time`.
