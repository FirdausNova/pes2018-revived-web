<div align="center">
  <img src="public/brand/r18-avatar.png" width="80" alt="">
  <h1>PES 2018 Revived Web</h1>
  <p>The player website for <a href="https://github.com/FirdausNova/pes2018-revived">PES 2018 Revived</a> on PC.<br>
  Download Revived Connect, learn the eight online modes, and check your match record.</p>
  <p>
    <a href="https://github.com/FirdausNova/pes2018-revived-web/blob/e26ca1780ec18d8566751948f9b3df1cf667b96a/README.id.md"><strong>Bahasa Indonesia</strong></a> &nbsp; · &nbsp;
    <a href="#quick-start">Quick start</a> &nbsp; · &nbsp;
    <a href="#launcher-sign-in">Launcher sign-in</a> &nbsp; · &nbsp;
    <a href="#deployment">Deployment</a> &nbsp; · &nbsp;
    <a href="https://github.com/FirdausNova/pes2018-revived-web/blob/e26ca1780ec18d8566751948f9b3df1cf667b96a/docs/API_CONTRACT.md">API contract</a>
  </p>
  <img src="https://raw.githubusercontent.com/FirdausNova/pes2018-revived-web/e26ca1780ec18d8566751948f9b3df1cf667b96a/docs/assets/home-en.jpg" width="100%" alt="The Revived home page with the launcher download and server status over a floodlit pitch">
</div>

**Choose your version** · [Revived Connect website](https://github.com/FirdausNova/pes2018-revived-web/tree/feat/rewrite-web) · [Current main branch](#current-main-branch)

The screenshot and setup instructions below cover `feat/rewrite-web`. The `main` branch still runs the original portal.

**Playing PES 2018?** You need your own PC copy with Patch 1.05 and Data Pack 4.00. Get the Windows launcher from the site's **Download** page, then follow **Guide**. To see your record, open **Settings → Profile** in Revived Connect.

**Hosting the site?** This repository builds seven pages in English and Indonesian using Astro, TypeScript, and CSS. The Python game server supplies live data. The static site has no database of its own, so players can still read the guide and browse modes while the server is offline.

## Quick start

Use Node.js 22.23.4 or newer and npm 9.6.5 or newer. From the repository root, run

```sh
git switch feat/rewrite-web
npm ci
npm run dev -- --host 127.0.0.1 --port 4321
```

Open [English](http://127.0.0.1:4321/) or [Bahasa Indonesia](http://127.0.0.1:4321/id/). For local sign-in, set the launcher's `portal` to `http://127.0.0.1:4321`. The [development proxy](https://github.com/FirdausNova/pes2018-revived-web/blob/e26ca1780ec18d8566751948f9b3df1cf667b96a/astro.config.mjs) forwards the site's API requests to `127.0.0.1:8080`.

| Page | English | Indonesian | What players can do |
| --- | --- | --- | --- |
| Home | `/` | `/id/` | Check server status, online player count, and game version. |
| Launcher | `/launcher/` | `/id/launcher/` | Explore Revived Connect through eight screenshots. |
| Modes | `/modes/` | `/id/modes/` | Choose a mode, from Quick Match to 11v11 Team Play. |
| Guide | `/guide/` | `/id/guide/` | Set up the game, repair a patch, or restore connection settings. |
| Download | `/download/` | `/id/download/` | Check the launcher version, file size, requirements, and SHA-256. |
| Changelog | `/changelog/` | `/id/changelog/` | Read release notes and server announcements. |
| My Account | `/account/` | `/id/account/` | View a profile, review results, change a player name, and sign out. |

## Launcher sign-in

1. Revived Connect requests a single-use code from `POST /auth/code`. The code expires after 60 seconds.
2. The launcher opens `/id/account/#code=…` or `/account/#code=…`. The site removes the fragment immediately and sends the code to `POST /auth/exchange`.
3. The browser keeps the one-hour Bearer session in the current tab's `sessionStorage`. It uses that session for profile, stats, name changes, and logout.

A new code also works in an already open account tab. An expired session or a `401` prompts the player to reopen the page from the launcher. A network failure, `429`, or server outage leaves a valid session intact.

> [!IMPORTANT]
> Use HTTPS outside loopback. Keep codes out of query strings and logs, and never put an admin token in the site. Review the [server's login policies](https://github.com/FirdausNova/pes2018-revived-web/blob/e26ca1780ec18d8566751948f9b3df1cf667b96a/docs/API_CONTRACT.md) before enabling sign-in on a public host. The default code policy is for local use.

## Deployment

[**Server setup guide in Indonesian →**](https://github.com/FirdausNova/pes2018-revived-web/blob/e26ca1780ec18d8566751948f9b3df1cf667b96a/docs/DEPLOYMENT.md) · Local, private LAN, and public hosting with example settings for all three projects.

```sh
npm run check
npm run build
npm run preview
```

Publish the contents of `dist/` at the site root. Serve each route's `index.html` and preserve fragments when redirecting account URLs. The browser reads [config.json](https://github.com/FirdausNova/pes2018-revived-web/blob/e26ca1780ec18d8566751948f9b3df1cf667b96a/public/config.json) at runtime. You can edit the deployed file without rebuilding.

```json
{ "apiBaseUrl": "/api/web/v1" }
```

- **Same host** — Forward `/api/web/v1/` to the game server through your reverse proxy.
- **Separate API host** — Set `apiBaseUrl` to a full URL such as `https://api.example.org/api/web/v1`. Add the exact website origin to `server.web_cors_origins`. The server also checks the Origin header on proxied requests.
- **Launcher files** — Point `release.download_url` at a file players can reach. The game server does not serve `/releases/`.

<details>
<summary><strong>Troubleshooting and integration tests</strong></summary>

| Symptom | Check |
| --- | --- |
| The launcher opens a connection error | Match the web host and port to `portal`. A server listening only on `::1` cannot receive connections to `127.0.0.1`. |
| The API returns `ORIGIN_NOT_ALLOWED` | Match scheme, host, and port exactly. `http://localhost:4321` and `http://127.0.0.1:4321` are different origins. Restart the game server after changing its configuration. |
| The site loads but status is unavailable | Check `apiBaseUrl` and `GET /status`. Home refreshes status every 30 seconds while the tab is visible. |
| My Account opens signed out | Open Profile from the launcher. If the launcher reports a failure, check the account link and code issuance policy on the game server. |

After building, run `python -B tests/account.py` with Python Playwright, Microsoft Edge, and the game server's test dependencies. The [integration test](https://github.com/FirdausNova/pes2018-revived-web/blob/e26ca1780ec18d8566751948f9b3df1cf667b96a/tests/account.py) uses a temporary database and covers sign-in, code reuse, same-tab account changes, expiry, and logout. Set `PES18_SERVER` to override the default server checkout at `../pes18_revived` and `TEST_BROWSER` to change the browser channel.

</details>

## Current main branch

<details>
<summary><strong>Original portal setup, community API, administration, and credits</strong></summary>

This standalone Astro site serves the LAN guide, downloads instructions, and game mode catalogue in English and Indonesian. Community pages connect to an optional read-only API.

```sh
npm ci
npm run dev
npm run check
npm run build
```

Deploy the contents of `dist/` to the root of a static site. English lives at `/` and Indonesian at `/id/`.

## Community API handoff

Copy `.env.example` to `.env` and set `PUBLIC_REVIVED_API_URL` to a base path such as `/api/community/v1` or a complete HTTPS URL. Rebuild when the value changes. For a cross-origin API, allow GET requests from the portal origin via CORS. The portal sends requests without credentials. Publish only data intended for public display.

Each endpoint is a GET relative to that base URL and returns `{"items":[...]}`. Return `200` with an empty array when a collection is available and empty. Return a non-2xx status when unavailable. The frontend distinguishes an unset base, an unavailable or invalid response, and an empty collection.

| Endpoint | Required item fields | Optional item fields |
| --- | --- | --- |
| `/results` | `playedAt`, `mode`, `home`, `away`, `score`, `status` (`final` or `interrupted`) | `penalties`, `homeTeam`, `awayTeam` |
| `/live` | `mode`, `home`, `away` | `score`, `minute` |
| `/lobbies` | `name`, `mode`, `players`, `capacity` | `locked` (boolean) |
| `/rankings` | `rank`, `player`, `division`, `points`, `rating` | |
| `/competitions` | `name`, `startsAt`, `status` (`upcoming`, `open`, `in_progress`, or `completed`) | `id`, `phase`, `format`, `rules`, `entryFrom`, `entryUntil`, `matchDeadline`, `endsAt`, `nextMatch`, `matchmaking` (array of `{startsAt, endsAt}`), `participants`, `participantsOnline`, `standings`, `standingsUpdatedAt`, `qualifiers`, `playoffs`, `results`, `winner` |

- Timestamps are ISO 8601 strings with a timezone. The browser displays them in the player's local time.
- A score is a tuple of two nonnegative integers in home/away order. Omit optional scores and penalties when unknown. Text fields are nonempty strings. Use the in-game mode names from [project.ts](src/data/project.ts) for the mode filter.
- Counts, ranking positions, points, ratings, and minutes are integers. Ranking positions start at 1, divisions range from 1 through 12, and rooms have positive capacity. A room's player count cannot exceed capacity.
- A fixture contains `home` and `away`, with optional `startsAt` and `score`. A playoff round contains `round` (display name) and `matches` (array of fixtures).
- Send results newest first and rankings in canonical rank order. The frontend filters the returned data in place, with the most recent six results on Home. Live matches and lobbies refresh every 30 seconds while the page is visible.

See [response examples](src/data/community.examples.json) and the [frontend reader](src/data/community.ts) for the contract. Use `?demo=filled`, `?demo=empty`, or `?demo=error` on the dev server to preview those responses. Demo data is excluded from public builds. Open a community page without a demo query or an API URL to verify the unconfigured state.

## Logo files

- [Revived R lockup](public/brand/r18-lockup.svg) for the site header, with vector text outlines.
- [Lime](public/brand/r18-lime.svg), [ink](public/brand/r18-dark.svg), and [white](public/brand/r18-white.svg) one-color marks.
- [Revived R avatar](public/brand/r18-avatar.png), [transparent monogram](public/brand/r18-transparent.png), and [favicon](public/revived.svg). Both PNGs are 512 × 512.

## Homepage leaderboards

GET `/leaderboards` returns `{"items":[...]}`. Each row has a metric, display name, nonnegative numeric value and optional detail (club, nation, or match count). Send rows in rank order within each metric. The portal shows the top six. Metrics are `active` (matches played), `goals` (user goals), `defence` (goals conceded per match, lowest first), `teams` (club selections), `scorers` (footballer goals), and `assists` (footballer assists).


## Player portal feeds

The static site exposes Connect & Play at `/play/`, the original host guide at `/play/host/`, seven selectable public modes at `/modes/?mode=…`, and direct detail links at `/match/?id=…`, `/players/?id=…`, `/online-tournaments/?id=…` and `/news/?id=…`. Existing `/competitions/?id=…` web links still work. All routes have Indonesian equivalents. Data editing and publishing remain the responsibility of the operator's backend.

An event can publish distinct entry, matchmaking, and match deadlines. Supply an interval for each matchmaking session, including separate intervals on either side of a break. A cup can be in progress between sessions. Result and playoff fixture IDs should match their IDs in `/results` so the match detail opens from the event. The site renders scheduled times in the visitor's time zone and accepts localized `phase`, `format`, `rules`, and playoff `title` values as `{en, id}`.

### Stadium photography

| Used in | Photo on Pexels |
| --- | --- |
| Home | [Siarhei Nester](https://www.pexels.com/photo/illuminated-soccer-stadium-at-night-28827841/) |
| Connect & Play | [Valeriy Pelts](https://www.pexels.com/photo/empty-football-stadium-interior-with-seating-29282860/) |
| Game Modes | [Sérgio Souza](https://www.pexels.com/photo/aerial-view-of-empty-soccer-stadium-32803517/) |
| Match Centre | [Mustafa Kılıç](https://www.pexels.com/photo/modern-football-stadium-with-spectators-on-tribunes-4487605/) |
| Match detail and active tournaments | [Santiago Sauceda González](https://www.pexels.com/photo/night-football-match-at-illuminated-stadium-31925496/) |
| Host guide and upcoming tournaments | [Matthias Groeneveld](https://www.pexels.com/photo/top-view-of-soccer-field-20559783/) |
| Staff login and tournament archive | [El gringo photo](https://www.pexels.com/photo/empty-soccer-stadium-with-red-accents-at-twilight-34649311/) |
| Player login | [Earth Photart](https://www.pexels.com/photo/panoramic-view-of-a-modern-soccer-stadium-34170115/) |
| News | [Eden FC](https://www.pexels.com/photo/enthusiastic-fans-enjoying-a-football-match-31544348/) |

- **Mode publication** — GET `/modes` returns published mode IDs. The public selector intersects these with its seven supported modes. Use stable `modeId`, match `id`, `homeId` and `awayId` on match records. Goals can include minute, scorer and assist. Provide stable player IDs, division, rating, wins, draws and losses on ranking records.
- **Rooms and clans** — include server, lobby, block and room ID. Team Play rooms may include two sides with occupied and vacant positions. GET `/clans` returns public members and an optional room ID.
- **Events** — competition records can include ID, phase, next match time, entry window, rules, format, participants and standings. Qualifier and bracket match IDs reference the same match detail as the results feed.
- **News** — GET `/news` returns published articles with ID, category, timestamp, optional expiry, priority, translated title, summary and body. An event or pack ID deep-links to its destination. The development fixture clock is fixed at 18 December 2026, 16:00 UTC so maintenance and semifinal previews are reproducible.
- **Releases** — GET `/downloads` returns entries keyed by `windows`, `base`, and `update`. Supply version, release timestamp, dependencies, source, credit, change notes, installation and recovery steps, plus an HTTP(S) destination when published. Windows metadata includes the server and elevation requirement. Base links should point to the original source. Supply the operator's actual file and tested steps before enabling its link. Demo records have no download destinations.

All feeds use the existing items envelope. Localized fields use en/id strings. See the response examples and schemas linked above. Serve valid empty collections during quiet periods and omit unknown optional scores or minutes.

## Administrator access

Open `/admin/login/` (Indonesian: `/id/admin/login/`). An authenticated editor can create bilingual news, save drafts, publish them to the public News feed, and return a published article to draft. Conflicting edits are rejected instead of overwriting a newer revision. The static admin page contains no private records.

The dashboard shows portal totals, a searchable account directory and the emulator's cup catalog. The **Player accounts** section switches between portal accounts and saved game accounts. The **Tournaments** section reads the enabled flag, participant count, capacity, and stored phase of non-myClub cups. Set `REVIVED_GAME_DB` on the Node service to enable these read-only game views. Set `REVIVED_EMULATOR_ADMIN_URL` to the emulator's operator-only admin URL to open its native cup, LiveUpdate and session controls. The two panels maintain their own access controls.

**Local development** uses the same-origin API bundled with the Astro dev server on localhost. The username defaults to `admin`. The first run creates a random local password in `~/.pes2018-revived/preview/dev-password.txt`. The SQLite file lives alongside it, outside the web root. Use the ordinary preview URL without a demo parameter to see published news. Demo URLs continue to show fixtures.

**Production** requires Node.js with `node:sqlite` (tested on Node 26), a persistent writable data directory and HTTPS. Set the server process environment variables `REVIVED_ADMIN_USER`, `REVIVED_ADMIN_PASSWORD` (minimum 12 characters), and optionally `REVIVED_ADMIN_DIR`. Run `npm run admin` as a single process. Reverse proxy `/api/editor/*` and `/api/player/*` from the same HTTPS site to its loopback port (4324 by default, configurable with `REVIVED_ADMIN_PORT`), preserving the public Host header. Serve the rest of the site from `dist/`. Set `PUBLIC_EDITOR_NEWS=true` before building to use the editor's news feed alongside the existing community API. The admin service is required for sign-in on a static deployment. Restarting it ends existing sessions. Back up the SQLite database using a SQLite-aware backup while it is running.

## Player portal and server overview

Players register and sign in at `/login/`. The dashboard is at `/account/`, with Indonesian equivalents under `/id/`. Portal credentials are stored in the portal database. To connect game records, set `REVIVED_GAME_DB` to the path of the emulator SQLite database, restart the service, and link only accounts whose ownership you have verified using the **Player accounts** tab. Use the emulator's account ID, not the player PID. The service reads ratings, divisions, points and match records from the game's `players` table through a read-only connection.

The network summary can read one record from `GET /status` with `state` (`online`, `offline`, or `maintenance`), `checkedAt`, optional `onlinePlayers`, and optional `divisionsPlayers`. Room and live match totals are computed from the corresponding feeds. Provide full active collections to keep those totals accurate. The Ctrl+K search indexes local navigation and published news. The community directory reads `/rankings`, while clubs and footballers use `/leaderboards`.

`/online-divisions/` groups the existing rankings, live and results feeds in one place. Use `modeId: "online-divisions"` for division entries, include the numeric division on results to enable division filtering, and supply stable match IDs to link to match details.

`/clans/` combines the public clan directory with Co-op rooms and match activity. `/team-play/` shows Team Play rooms with occupied and vacant positions when the lobby feed supplies them. Players enter rooms in the game.

</details>

---

[Photo credits and licenses](https://github.com/FirdausNova/pes2018-revived-web/blob/e26ca1780ec18d8566751948f9b3df1cf667b96a/public/photos.txt) · [Barlow](https://github.com/jpt/barlow) · Launcher screenshots from Revived Connect 1.3.0

Unofficial fan project. This repository contains no PES 2018 game files.
