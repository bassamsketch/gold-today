# Gold Today: notes for Claude sessions

## The daily news line (app/data/why.json)

When a session's task is to write the "latest gold news" line, **`docs/news-routine.md` holds the full
instructions. It takes precedence over any older steps in a stored routine prompt.** An older prompt tells the
session to WebFetch www.cnbc.com and www.kitco.com and then fall back to web search. Those hosts do not resolve in
the cloud sandbox. Web search alone rarely finds a mainstream article dated that day that also states a reason. So
the lines for 2026-12-15 and 2026-12-16 were not written.

GitHub's own machines have already gathered the day's articles and pushed them to the branch `news-feed`. Reading
them needs only git and `gh api`, which work in the sandbox:

```sh
node scripts/gold-news.mjs day              # which day to write, and any missed days (write those first)
node scripts/gold-news.mjs sources <day>    # starts the gathering workflow, waits for its file and prints it
                                            #   (it can take up to 9 minutes: run it with a Bash timeout of 600000 ms)
git fetch origin news-feed && git show FETCH_HEAD:days/<day>.json   # the file from an earlier run, at once
```

Each file holds:

- `articles`: CNBC and Kitco News, each with the opening text as read that day.
- `headlines`: Google News titles from Reuters, Bloomberg, CNBC, Kitco, the FT, the WSJ and AP.
- `close`: the closes. Use them as step 4 of the doc says. Rely on two closes only when `consecutive` is true, and
  on `live` only when `liveAtClose` is true.

- `pmReport`: whether Kitco's end-of-day report, the article that covers the whole session, is among them. When it is
  missing and the command says to wait, wait and run it again.

Read this file **before** you try any news site or web search. Conclude that no article can be confirmed only when
the file holds nothing usable and the fallbacks in step 3 of the doc fail too.

Before committing a line, run `node scripts/gold-news.mjs check <day>` and `npm test`. When you write more than one
day, push them one at a time, oldest first, as the doc says.

## The bank forecasts (app/data/forecasts.json)

When a session's task is to refresh the forecasts (a routine does it on the 1st of each month):

- Look up every bank already in the file first. When a bank has cut or raised its forecast since the date in
  `published`, replace the old figure. When its new year-end or fourth-quarter figure cannot be found, take the bank
  out: an old figure is wrong, not just old. (In December 2026 the page showed Morgan Stanley's $5,250 for two weeks
  after the bank had cut its forecast.)
- Then look for named banks that are missing, low ones as much as high ones, so the range is not one-sided. Kitco
  News, Reuters, Bloomberg, CNBC, investingLive or the bank's own page may be cited, never a crypto exchange's feed.
- Use only year-end figures (no `period`) and fourth-quarter figures (`"period": "Q4"`) for the same year. A yearly
  average is not one of them.
- Set `asOf` to the day of the check, run `npm test`, and commit only that file.

## Before every release of the app

Run `node scripts/precache.mjs` after the last change under `app/`, then `npm test`. After changing any wording, also
run `node scripts/review-strings.mjs`. Changes to data files alone need neither.
