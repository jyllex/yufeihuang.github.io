# Rehearsal times

`/rehearsals/#c=<code>` is the page performers open from their link; `/rehearsals/manage/` is the
owner's page. Both exist in English, Japanese and Chinese, are `noindex`, and are in neither the
menu nor the sitemap. Two places: Sengawa (仙川) and Chofu (調布), set in `rehearsals-lib.js`
(`PLACES`) and `Code.gs`.

- Most performers use a phone, so everything is made for one first. Their page asks for a name
  and an instrument once (kept in the phone as `yh-reh-me`, and by the script as `who:<id>`), then
  shows a calendar, days across and hours down, sized to fit one screen: drag to mark, tap a day's
  name for the whole day, "Same as the week before", Undo. Next pieces open straight to it.
- On arrival the page explains itself in numbered steps (`reh.step*`), then shows the names to tap; the
  form for someone not listed is folded below. On the calendar, 使い方 / Help opens the same steps.
- The owner need not type anyone in: performers join the list when they send their times. People
  from earlier pieces can be added with one tap. The owner's own id is always `owner`.
- The owner's calendar counts who is free per half hour (burgundy = everyone ticked); a chosen day
  opens as a score, player by player.
- Performers: `_build/static/js/rehearsals.js`. Owner: `rehearsals-manage.js`. Shared drawing,
  overlap search, dates: `rehearsals-lib.js`. Styles: `10-rehearsals.css`. Words: `reh.*` in
  `content/i18n.json` (`reh.msg.*` are the messages the owner copies).
- Storage: `_build/rehearsals/Code.gs`, a Google Apps Script web app in the owner's account. It
  keeps everything in the script's own properties, and emails the owner (`MAIL`) a copy of every
  answer a performer sends or changes. It may send mail; it cannot read mail, files or calendars. Its address goes
  in `content/site.json` → `rehearsals.endpoint`; while that is empty the page says it is not open.
- Names, times and the owner's key live only in that script. **Never commit any of them here:
  the repository is public.** The endpoint address itself is not secret.
- Preview builds run the same `Code.gs` in the browser on invented players (`demo-shim.js`).

## Safety nets

- An answer is stored first; then its email is marked due (`due:<piece>:<person>`) and crossed off once sent.
  A refused email goes out with the next answer or the owner's next visit.
- Each email carries the whole piece: a `.csv` to read and a `.json` the planning page restores
  ("Restore from a backup"; a newer answer already there stays). Deleting a piece or a person who
  answered emails such a copy first, and is refused if it cannot.
- The performer's phone keeps what it last sent (`yh-reh-sent:…`) and offers it again if the server has nothing.
- "Answer in words" (`words: true`) is never counted until the owner enters the times for that person.
- The pages show words and restore only when the script answers `v` 3 or more, so they may be published
  before the script is redeployed.

## Setting up the storage (once)

1. Signed in to the owner's Google account, open script.google.com → New project; name it
   "Rehearsal times"; replace the contents of `Code.gs` with `_build/rehearsals/Code.gs`; save.
2. Choose the function `setup` and press Run. The log shows the owner's private link
   (`/rehearsals/manage/#key=…`). The owner bookmarks it.
3. Deploy → New deployment → Web app; execute as "Me"; who has access "Anyone". Copy the address
   ending in `/exec` into `site.json`, build, publish.

The script needs one Google permission, to send email as the owner; run `testEmail` once and
allow it before deploying. To change the script later, use Deploy → Manage deployments → Edit → New version, so the address
stays the same. `resetOwnerKey` makes a new private link.

## Who can see what

- The owner's key opens everything. It is sent in the request body, never in an address.
- Anyone with a piece's link can read its title, the performers' names and the set rehearsals, and
  can open or change the times under any name on the list (two people with the same full name count as one). That keeps it free of accounts; if a
  link gets out, delete the piece and make a new one.
