<div align="center">
  <img src="public/brand/r18-avatar.png" width="80" alt="">
  <h1>PES 2018 Revived Web</h1>
  <p>The player website for <a href="https://github.com/FirdausNova/pes2018-revived">PES 2018 Revived</a> on PC.<br>
  Download Revived Connect, learn the eight online modes, and check your match record.</p>
  <p>
    <a href="README.id.md"><strong>Bahasa Indonesia</strong></a> &nbsp; · &nbsp;
    <a href="#quick-start">Quick start</a> &nbsp; · &nbsp;
    <a href="#launcher-sign-in">Launcher sign-in</a> &nbsp; · &nbsp;
    <a href="#deployment">Deployment</a> &nbsp; · &nbsp;
    <a href="docs/API_CONTRACT.md">API contract</a>
  </p>
  <img src="docs/assets/home-en.jpg" width="100%" alt="The Revived home page with the launcher download and server status over a floodlit pitch">
</div>

## Where to start

**Playing PES 2018?** You need your own PC copy with Patch 1.05 and Data Pack 4.00. Get the Windows launcher from the site's **Download** page, then follow **Guide**. To see your record, open **Settings → Profile** in Revived Connect.

**Hosting the site?** This repository builds seven pages in English and Indonesian using Astro, TypeScript, and CSS. The Python game server supplies live data. The static site has no database of its own, so players can still read the guide and browse modes while the server is offline.

## Quick start

Use Node.js 22.23.4 or newer and npm 9.6.5 or newer. From the repository root, run

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 4321
```

Open [English](http://127.0.0.1:4321/) or [Bahasa Indonesia](http://127.0.0.1:4321/id/). For local sign-in, set the launcher's `portal` to `http://127.0.0.1:4321`. The [development proxy](astro.config.mjs) forwards the site's API requests to `127.0.0.1:8080`.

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
> Use HTTPS outside loopback. Keep codes out of query strings and logs, and never put an admin token in the site. Review the [server's login policies](docs/API_CONTRACT.md) before enabling sign-in on a public host. The default code policy is for local use.

## Deployment

[**Server setup guide in Indonesian →**](docs/DEPLOYMENT.md) · Local, private LAN, and public hosting with example settings for all three projects.

```sh
npm run check
npm run build
npm run preview
```

Publish the contents of `dist/` at the site root. Serve each route's `index.html` and preserve fragments when redirecting account URLs. The browser reads [config.json](public/config.json) at runtime. You can edit the deployed file without rebuilding.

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

After building, run `python -B tests/account.py` with Python Playwright, Microsoft Edge, and the game server's test dependencies. The [integration test](tests/account.py) uses a temporary database and covers sign-in, code reuse, same-tab account changes, expiry, and logout. Set `PES18_SERVER` to override the default server checkout at `../pes18_revived` and `TEST_BROWSER` to change the browser channel.

</details>

---

[Photo credits and licenses](public/photos.txt) · [Barlow](https://github.com/jpt/barlow) · Launcher screenshots from Revived Connect 1.3.0

Unofficial fan project. This repository contains no PES 2018 game files.
