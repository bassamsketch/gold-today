# The daily news routine

A scheduled Claude routine writes the "latest gold news" line, `app/data/why.json` (design 7.11, N11), after each
trading session. This file is the routine's full instructions. Its stored prompt should only point here (see
"Stored prompt"), so that a fix to the steps is a commit to this file and the prompt needs no editing.

Why it works this way: the routine runs in a cloud sandbox whose network may block news sites. On 2026-12-07
`www.cnbc.com` did not resolve there and no line was written. So the articles are read on GitHub's machines by the
workflow **Gold news sources** (`.github/workflows/gold-news-sources.yml`). It pushes them to the branch
`news-feed`, and the routine reads them with git. The routine's only network needs are GitHub (git and `gh api`)
and the web search tool.

`CLAUDE.md` at the repository root points every Claude session here. That makes a routine whose stored prompt
still holds the older inline steps (WebFetch CNBC and Kitco, then web search) use the gathered articles as
well. It is a safety net: the stored prompt below should still replace the older one. Lines for 2026-12-15 and
2026-12-16 were missed because the stored prompt had never been switched over.

## Stored prompt

Paste this as the scheduled task's prompt (claude.ai/code → Routines). Run it at 17:45 New York time, Monday to
Friday: that is 02:45 in Muscat, Tuesday to Saturday, in winter (22:45 UTC), and 01:45 while New York keeps summer
time (21:45 UTC; from 14 March 2027). Two things meet at that hour:

- New York has closed (at 17:00 there), and gold's price stands still until 18:00. The routine's first command starts
  the daily close job, which then reads the closing price from the live feed. An hour later it has to wait for
  another source, which often answers late.
- Kitco's end-of-day "PM Report", the article that covers the whole session, is usually out. In December 2026 it
  came between 21:49 and 23:13 UTC, and 11 of the 12 whose time is known were out by 22:45. A run that starts
  earlier, or a late report, is covered by step 2: the command says when to wait and run it again.


> Keep the "latest gold news" line of Gold Today up to date. Work in the GitHub repository bassamsketch/gold-today.
> First run `git fetch origin main && git checkout -B main origin/main`. Then follow `docs/news-routine.md` from
> that checkout exactly, step by step. When a step tells you to stop, stop. When the run fails or stops for any
> reason other than "done" or "closed", send a push notification saying what went wrong and what the owner can do.

On 24 December 2026 the routine still ran at 22:05 UTC with an older prompt that holds its own steps. `CLAUDE.md`
makes such a run follow this file.

## Steps

1. **Pick the day.** Run `node scripts/gold-news.mjs day`. It prints `{"day", "action", "missed"}`.
   - `action` is `done`: the line for that day is already written. Stop, and send no notification.
   - `action` is `closed`: the market was shut that day (New Year, Good Friday, Christmas). Stop, and send no
     notification.
   - `action` is `write`: write the line for `day`. When `missed` names earlier days, write each of them first,
     oldest first, by steps 2 to 7. Each is a commit of its own, and the last one is `day`. A missed day with no
     article that can be confirmed is skipped.

2. **Gather the articles.** Run `node scripts/gold-news.mjs sources <day>` with a Bash timeout of 600000 ms. It
   starts the daily close job and the gathering workflow, waits up to 9 minutes for the articles, and prints them:
   - `articles`: CNBC and Kitco News articles of that day about gold, each with `source`, `url`, `title`,
     `published` (UTC), `description` and the opening `text`. When the story could not be found in the page, `text`
     is empty and `textMissing` is true: use only its title and description, or choose another article.
   - `headlines`: Google News headlines about gold from Reuters, Bloomberg, CNBC, Kitco, the FT, the WSJ and AP,
     published that day (UTC). Each has only a title, an outlet and a Google link.
   - `pmReport`: whether Kitco's end-of-day report is among them. When it is not and the command's last line says to
     wait, run `sleep 590` and then the same command again, until the report is there or that line is gone.
   - `close`: `close` (that day's closing price, when the run read it), `previous` (the close before it) and
     `live` (the live price when the workflow ran).
   - `sources`: which sites could be read, and the error for each that could not.

   If the command fails, read the file the workflow pushed earlier: `git fetch origin news-feed && git show
   FETCH_HEAD:days/<day>.json`. If there is none, go to step 3 for every source.

3. **Choose one article.** Choose one mainstream article published on `day` (UTC) that says why gold moved in
   that session. Prefer an item from `articles`: the text was read on that day, so it can be trusted as written.
   Prefer a late item (a Kitco "PM" report or CNBC's afternoon story), because it covers the whole session.
   Only when `articles` holds nothing usable, try these in order:
   - WebFetch the article or listing pages (https://www.cnbc.com/gold/ , https://www.kitco.com/news/ ). If a host
     does not resolve, do not try other sites one by one.
   - WebSearch with mode "extended", an outlet and the date in the query (for example "Reuters gold price
     December 7 2026"). Check the date of every result. Do not pass `allowed_domains` that include reuters.com,
     wsj.com, ft.com or apnews.com: the search tool refuses those domains. Use a result only when the result
     itself shows that day's date and the reason.

   Rely only on CNBC, Reuters, Bloomberg, the Financial Times, the Wall Street Journal, AP or Kitco News. Never use
   price trackers or aggregators (Fortune, Forbes, goodreturns, Mitrade, JM Bullion, goldprice.com and the like),
   crypto-exchange news feeds, press releases, forums, blogs or social media. If no such article can be confirmed,
   write nothing for that day, say why in the final message, and notify the owner.

4. **Check the direction.** Gold "rose" or "fell" by the app's measure: the closing price of `day`, when New York
   stops trading (22:00 UTC in winter, 21:00 UTC in summer), against the close before it. Use, in this order:
   `close.close` with `close.previous` from step 2; the last two entries of `daily` in `app/data/history.json` after
   `git pull --rebase origin main`, when the last one is `day`; `close.live` with `close.previous`, only when
   `close.liveAtClose` is true (read in the hour after New York closed; a live price of any other hour has moved on);
   or the article's own change figure (for example "up $37.90") against the session before. Kitco measures that
   figure from its own previous-day price. On a day it calls nearly flat (under about 0.2%), the two can disagree,
   so write nothing unless a close confirms the direction. A morning article can also be out of date by the evening:
   on 25 November, 4 December and 9 December 2026 the line said gold fell and the day ended higher, so the app hid
   it. Two closes count only when they are consecutive sessions: in step 2's file `close.consecutive` is true; in
   `history.json` no trading day lies between them. A close missing from the
   history (as 2026-12-14's was) makes the pair span two sessions, so skip that pair and use the next source. If
   the article's direction disagrees with consecutive closes, the closes win: write about the move they show, and
   give the reason only if the article supports it for that direction. If the direction cannot be confirmed,
   write nothing, and notify the owner.

5. **Write the line.** Overwrite `app/data/why.json` with exactly these five fields, in this order:
   `{"date": "<day>", "ar": "...", "en": "...", "source": "...", "url": "..."}`.
   - `source` is one of: CNBC, Reuters, Bloomberg, Financial Times, The Wall Street Journal, AP, Kitco News.
   - `url` is the https link to the article on that outlet's own site. A Google News link is accepted only for a
     headline found nowhere else, and then the checker will refuse it: use WebSearch to find the outlet's own link.
   - One plain sentence in each language, at most 22 words, saying which way gold moved and the main reason. Facts
     only: no advice, no predictions, nothing about whether it is a good time to buy or sell.
   - Arabic: Modern Standard Arabic with neutral forms (no gendered "you"), Western digits 0-9, no English words.
     Style: "تراجع الذهب مع ارتفاع الدولار وتوقّع رفع الفائدة الأمريكية بعد بيانات اقتصادية قوية."
   - English: the same meaning in plain words, starting with "Gold". Style: "Gold fell as the dollar strengthened
     and markets expect a US interest rate rise after strong economic data."
   - One JSON object, two-space indentation, UTF-8, a final newline. Write it with
     `node -e 'process.stdout.write(JSON.stringify(<object>, null, 2) + "\n")' > app/data/why.json` or the Write
     tool.

6. **Check it.** Run `node scripts/gold-news.mjs check <day>`, then `npm test`. If `npm test` rejects the glob
   because Node is older than 22, run `node --test tests/*.test.js`. If the checker names a fault, fix the line
   and check again. If a test fails and the line is not the cause, do not commit: notify the owner with the
   failure.

7. **Commit and push.** Commit only `app/data/why.json`, with exactly the message
   `data: latest gold news (<day>)` and no trailer lines (no Co-Authored-By, no Claude-Session). Push with
   `git push origin HEAD:main`. If the push is rejected because main moved, run `git pull --rebase origin main`
   and push again (up to 4 times). If it is refused for lack of permission (403), stop and notify the owner: do
   not try other ways to write to the repository.

8. **Report.** In the final message, give the two sentences and the source link for each day written. Send no
   notification when everything worked.

## What the owner may need to do

- **Allow the news sites (optional).** The routine works without this. To let it also read the sites directly,
  open the routine's cloud environment at claude.ai/code. Set its network access to Custom, and add
  `www.cnbc.com`, `www.kitco.com` and `news.google.com` to the allowed domains.
- **When the workflow fails.** Open Actions → Gold news sources on GitHub. A site that changed its pages shows as
  `failed` under `sources`, or gives 0 articles. The routine then falls back to web search, so the line is still
  written. Fix `scripts/gold-news.mjs` and its tests when that happens.
