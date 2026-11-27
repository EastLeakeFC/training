# East Leake Training

Private coaching board for East Leake FC. Pick what you want to work on, and the catalogue shortlists the drills that train it.

The club workbook is the source. Each drill is tagged with the same coaching elements, and the sheets have been turned into a pitch you can edit plus the coaching card in normal text. The original scan stays on the drill page.

## Using it

1. Tap a principle or a technique. The shortlist keeps drills tagged with that element.
2. Tap another. By default a drill has to match **all** of them. Switch to **any** if you want the wider list, ranked by how many tags overlap.
3. Narrow it with the search box or by phase: arrival, game related, or advanced.
4. Open a drill. The pitch is drawn in club colours. The card beside it is the wording from the sheet: organisation, description, scoring, progressions, and the rest.
5. **Edit pitch** if a marker is off. Drag what is there, or add a player, ball, cone, goal, zone, or arrow. Recolour a bib by selecting a player and tapping a colour. **Trace** lays the original diagram underneath. **Reset** puts the mapped version back.
6. Open **Original sheet** if you want the scan.

### Building a session

1. Tap **+** on a drill in the shortlist, or **Add to session** on a drill page. A bar at the bottom shows how many activities you have and the total time.
2. Open **Session** in the header. Each activity starts with a rough time: 15 minutes for an arrival activity, 20 for game related or advanced. Change it in 5-minute steps, put the activities in order, and set a start time if you want clock times.
3. **Send it** by WhatsApp, email, the phone's share sheet, or Copy. The message lists the plan and ends with a link. Opening the link shows the shared session, and **Save as a new session** adds it to that device's sessions under the sender's name, without touching the ones already there.

Each activity on the session page shows its pitch (with your edits), and **How to run it** opens the coaching card. **Print** (or Save as PDF) gives the running order on the first page, then a page per activity with its pitch and full card.

The link also carries any pitch edits you've made to the drills in the session. Whoever opens it sees your corrected pitches, and **Save as a new session** saves them on their device, replacing their own edits to those pitches (the banner says which first).

Keep as many sessions as you like. At the top of the session page you can name the open one, switch to another, or start, duplicate and delete sessions. **Add to session** adds to whichever is open, and starts "Session 1" if none is.

### Running a session

**Start session** on the session page opens run mode, made for a phone at the touchline. It shows one activity at a time:
- the activity's name and part, with a big countdown for its minutes
- its pitch, with How to run it
- what's next
- Pause, Next, Previous, +1 min and End session

When time's up the phone buzzes and beeps once, and the clock counts over time until you tap Next. The screen stays awake while run mode is open.

The timer works from clock time, so it stays right if the phone locks. A run in progress is saved (`localStorage`, key `elfc-run:v1`): reloading, or leaving and tapping **Resume session**, carries on where you were. Running a session never changes the plan, and +1 min only adds time to this run. **End session** shows how long each activity took against the plan.

Sessions are saved in this browser, one `localStorage` key per session: `elfc-session:v2:<id>`. Each is a record with `id`, `name`, `createdAt`, `updatedAt`, the drills and the start time. `elfc-sessions:v2` holds the device's order and which session is open. A session saved before named sessions existed (`elfc-session:v1`) becomes "My session" the first time the page loads. Storage sits behind the `SessionRepository` interface in `src/lib/session-repository.ts`, so sessions can move to a database later without changing the components.

A share link carries the plan and its name in its address, for example `/session?s=<slug>~15,<slug>~20&t=18:00&n=U10%20Tuesday`, so nothing is stored on a server.

Pitch edits are saved in this browser only (`localStorage`, key `elfc-pitch:<slug>`). There are no accounts, and nothing is written to a database.

## Problems

Every page ends with **Spotted a problem? Email digital@eastleakefc.co.uk**. If something crashes, the error screen offers **Email us about this** and **Reload**. Either way, the coach's email app opens with a message ready to send. It has space at the top for what happened, then details to help fix it:
- the page address
- the app version: the commit, plus the branch on a preview, taken from Cloudflare's `WORKERS_CI_COMMIT_SHA` and `WORKERS_CI_BRANCH` at build time, or from `git` locally
- the time, browser, screen size and theme
- the last five JavaScript errors on this visit

The session itself isn't included. Errors are kept for the visit in `sessionStorage` (`elfc-errors`), so they survive a reload. The coach sees everything before sending and can edit it.

## Run it

Node 22.

```bash
npm install
npm run dev
```

Then open [http://localhost:8080](http://localhost:8080).

`npm run typecheck`, `npm run lint` and `npm test` check the project. The **Checks** workflow (`.github/workflows/checks.yml`) runs all three on every pull request and on `main`; `npm run build` runs in the Cloudflare build.

## Deploys and previews

The board runs on Cloudflare Workers, built by Workers Builds. A push to `main` deploys production. A push to any other branch runs `npx wrangler preview`, and the pull request gets a comment with its Preview URL, `https://<branch>-training.<subdomain>.workers.dev`. Later pushes to the branch update the same URL, so you can check a change before merging it.

`wrangler.jsonc` turns on the Preview host (`preview_urls`) and the `previews` block. Wrangler is pinned in `devDependencies` because Worker Previews need 4.135 or later. In the Cloudflare dashboard (Workers & Pages → training → Settings → Builds), **Enable Preview Builds** must be ticked and the Preview command left as `npx wrangler preview`.

## What is in the repo

| Path | What it is |
| --- | --- |
| `src/data/drills.json` | The catalogue. 104 drills, their phase, and the elements tagged on each one. |
| `src/data/layouts.json` | The mapped pitch (players, goals, zones, shape) and the coaching text read off the sheets. |
| `public/drills/` | Original sheet images, plus a pitch crop used by Trace. |
| `public/og.jpg` | The share-card image. The share-card tags (`og:*`, `twitter:card`) and the manifest link are set in `src/routes/__root.tsx`; the manifest is `public/manifest.webmanifest`. |
| `public/images/` | Bantams and Robins crests, copied from eastleakefc. The one in the header is the theme switch. |
| `attachments/` | The workbook the catalogue was converted from. |

A drill’s phase comes from its name: arrival activities, game related practice, or advanced game related practice.

The elements match the spreadsheet columns:

- **Principles, attack.** Penetration, creating space, movement, creativity, control and restraint.
- **Principles, defend.** Delay, cover and balance, support, press, compactness.
- **Technical, attack.** Passing, receiving, turning, dribbling, finishing.
- **Technical, defend.** Marking, intercepting, pressing, covering.

Choosing several elements filters with AND. That is the same idea as the workbook macros, which kept rows where the chosen column was 1.

## The pitch maps

Coloured dots on a diagram become players. Boxes become zones. Goals become goals. A diamond-shaped area stays a diamond.

Straight PowerPoint pitches map cleanly (Team Tag, Build or Break). Sheets with two pitches, hatched goals, or a lot of arrows are a starting point. Use Edit pitch and Trace to correct them. Coaching cards the OCR could not read cleanly are typed up by hand in `scripts/notes-overrides.json`, and drill names that needed fixing are in `NAME_OVERRIDES` in `scripts/extract-drills.py`. One Direction's sheet is an EMF drawing; `extract-drills.py` uses the converted PNG in `attachments/emf-png/` (or converts it with LibreOffice if that file is missing). The original image is on every drill page.

Tag fixes live in `scripts/tag-overrides.json`, which `extract-drills.py` applies on every rebuild. Each entry says whether it came from the workbook or was inferred: Through the Gates' Delay cell holds a stray backtick and is read as a tick, and 1 v 2 & 2 v 1 has no tags in the workbook, so its tags are inferred from its sheet. `scripts/sheet-notes.json` adds a visible note to drills whose sheet in the workbook is a copy of another drill's (Fruit and Veg, Land Mines).

The wording was read from the sheet images, so the odd line is still a little rough. The card is easier to scan than the scan itself.

## Rebuilding the data

You do not need these to run the board. They are how the workbook became the files above.

```bash
python3 scripts/extract-drills.py
python3 scripts/extract-pitches.py
python3 scripts/crop-notes.py
node scripts/reocr-notes.mjs
node scripts/tidy-notes.mjs
```

`extract-drills.py` expects the workbook at `attachments/FOOTBALL TRAINING FOR WEBSITE CONVERSION.xlsm`. Pitch detection needs Python with Pillow, numpy, and scipy. The notes scripts use `tesseract.js`, which is already a dependency.

## Stack

[TanStack Start](https://tanstack.com/start), React 19, and Tailwind CSS 4. Type is Plus Jakarta Sans for headings and Inter for body. The colours follow the club site: near-black `#0d0d0d`, orange `#f37b01`, warm off-white `#f6f4f1`.
