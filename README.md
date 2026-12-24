# מערכת ניטור מחאות · Israel Protest Monitor

מפה ורשימה ציבורית של מחאות מוכרזות בישראל, עם תאריך, שעה (שעון ישראל),
מיקום וקישור למקור לכל רשומה.

A public, source-linked map and list of announced protests in Israel, with
date, time (Asia/Jerusalem), location and a source link for every record.
Live site (once Pages is enabled): https://lenakold.github.io/israel-protest-monitor/

## מה יש כאן / What's here

- `index.html`, `app.js`, `style.css` — static Hebrew RTL site, no build step.
  Leaflet + OpenStreetMap tiles, day picker, hour slider (00:00–24:00) with a
  glow curve (faint from 2 hours before start, peak at start, gone 4 hours
  after), filters, search, client-side CSV export.
- `data/events.json` — the sanitized public dataset the site loads.
- `scripts/validate_data.py` — stdlib-only validator run in CI before deploy.
- `.github/workflows/pages.yml` — validate + deploy to GitHub Pages on push,
  on a daily schedule, or manually. No secrets required; the whole run takes
  well under 10 minutes.

## מקורות ושיטה / Sources and method

Records come from public posters and posts only (organizer pages, public
groups, news reports), OCR'd and cross-checked against the linked source.
Each record keeps its source link, confidence level, and a cross-check note.

Boundaries, applied to every record before publication:

- No phone numbers, even when they appear on a public poster.
- No exact home addresses; a protest outside a named person's home is
  recorded at city level only.
- No closed-group invite links, and no identification of private people.
- A record whose source does not support its date/time/place is kept but
  marked **לא מאומתת** (unverified), shown with a red badge, and excluded
  from the next-event header and confirmed counts.
- A location known only at city/area level is marked **מיקום מוערך**
  (estimated) and pinned at city level.

## עדכון יומי / Daily update

Muse refreshes public sources each morning (~09:02 Asia/Jerusalem), splits
multi-location announcements into one record per place, deduplicates on
normalized location + date + time (merging sources), and pushes the updated
`data/events.json` to `main`. That push triggers the workflow, which
validates the data and deploys GitHub Pages. A scheduled run at 07:15 UTC
(09:15 IST in winter, 10:15 IDT in summer — GitHub cron is UTC and does not
follow DST) republishes as a safety net.

## פיתוח מקומי / Local development

```sh
python3 scripts/validate_data.py
python3 -m http.server 8000   # then open http://localhost:8000/
```

## רישיון / License

MIT — see `LICENSE`. Event data is compiled from public sources; each record
links to its source.
