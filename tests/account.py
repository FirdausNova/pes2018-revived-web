"""Exercise the static account pages against a disposable game-server fixture."""
import functools
import http.server
import os
from pathlib import Path
import sys
import threading
import unittest

from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, os.environ.get("PES18_SERVER", str(ROOT.parent / "pes18_revived")))
from tests.helpers import ServerTestCase


class StaticFiles(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class AccountTest(ServerTestCase):
    async def test_handoff(self):
        files = functools.partial(StaticFiles, directory=str(ROOT / "dist"))
        web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), files)
        threading.Thread(target=web.serve_forever, daemon=True).start()
        self.addCleanup(web.server_close)
        self.addCleanup(web.shutdown)
        origin = f"http://127.0.0.1:{web.server_port}"
        api = f"http://127.0.0.1:{self.http.bound_port}/api/web/v1"
        self.cfg.web_cors_origins = [origin]

        # Only the temporary database owned by ServerTestCase is used.
        player_id = "76561197960267366"
        user = self.db.get_or_create_account("110000100000666", steam_id=player_id)
        _, player = self.db.create_player(user, "Ritmada")
        rival = self.db.get_or_create_account("110000100000777", steam_id="76561197960267639")
        _, opponent = self.db.create_player(rival, "RivalFC")
        self.db.record_match_result(
            match_id="m_101", room_id=1, home_pid=player.pid, away_pid=opponent.pid,
            home_team_id=109, away_team_id=108, home_score=2, away_score=1,
            winner_side="WINNER_HOME", match_category="RANK_MATCH",
        )
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(channel=os.getenv("TEST_BROWSER", "msedge"))
            page = await browser.new_page(reduced_motion="reduce")
            await page.route("**/config.json", lambda r: r.fulfill(json={"apiBaseUrl": api}))
            async def mint(identity=player_id):
                # Only the launcher requests codes. Never include credentials in assertions.
                response = await page.request.post(api + "/auth/code", data={"steam_id": identity})
                self.assertEqual(response.status, 200)
                return (await response.json())["code"]

            for route, width, name in [("/id/account/", 1440, "José"), ("/account", 390, "Fútbol")]:
                await page.set_viewport_size({"width": width, "height": 900})
                link = origin + route + "#code=" + await mint()
                await page.goto(link)
                await expect(page.locator("#name")).to_be_visible()
                self.assertFalse(await page.evaluate("Boolean(location.hash)"))
                await expect(page.locator("#recent")).to_contain_text("2 : 1")
                await page.fill("#name", "⚽")
                await page.click("#rename button")
                await expect(page.locator("#result")).not_to_be_empty()
                await page.fill("#name", name)
                await page.click("#rename button")
                await expect(page.locator("#player-name")).to_have_text(name)
                await page.click(".language")
                await expect(page.locator("#name")).to_have_value(name)
                async with page.expect_response("**/auth/logout") as logout:
                    await page.click("#logout")
                self.assertEqual((await logout.value).status, 200)
                self.assertEqual(await page.evaluate("sessionStorage.length"), 0)
                await page.goto("about:blank")
                async with page.expect_response("**/auth/exchange") as replay:
                    await page.goto(link)
                self.assertEqual((await replay.value).status, 401)
                await expect(page.locator("#entry")).to_be_visible()
                await expect(page.locator("#notice")).to_have_text(
                    "Buka lagi dari launcher" if route.startswith("/id/") else "Open again from the launcher"
                )

            # Keep the document alive throughout these handoffs, including after a 401.
            await page.goto(origin + "/id/account/")
            await expect(page.locator("#entry")).to_be_visible()
            await page.evaluate("window.sameDocument = true")
            exchanges = []
            page.on("request", lambda req: exchanges.append(1)
                    if req.url.endswith("/auth/exchange") and req.method == "POST" else None)

            async def change_hash(code):
                await page.evaluate("code => { location.hash = 'code=' + encodeURIComponent(code) }", code)
                await page.wait_for_function("!location.hash && !window.revivedLoginCode")
                self.assertTrue(await page.evaluate("window.sameDocument === true"))

            await change_hash(await mint())
            await expect(page.locator("#name")).to_be_visible()
            self.assertEqual(len(exchanges), 1)
            await page.evaluate("window.originalSession = sessionStorage.getItem('revived.session')")
            for status in [429, 503, None]:
                async def interrupt(request):
                    if status is None:
                        await request.abort()
                    else:
                        await request.fulfill(status=status, json={"ok": False})

                await page.route("**/auth/exchange", interrupt)
                await change_hash("intercepted")
                await expect(page.locator("#notice")).to_have_text("Coba lagi sebentar")
                self.assertTrue(await page.evaluate(
                    "!!window.originalSession && window.originalSession === sessionStorage.getItem('revived.session')"
                ))
                await page.unroute("**/auth/exchange", interrupt)

            await page.evaluate("delete window.originalSession")
            await change_hash(await mint("76561197960267639"))
            await expect(page.locator("#name")).to_have_value("RivalFC")
            self.assertEqual(len(exchanges), 5)
            await page.route("**/me/name", lambda r: r.fulfill(status=401, json={"ok": False}))
            await page.fill("#name", "NewName")
            await page.click("#rename button")
            await expect(page.locator("#notice")).to_have_text("Buka lagi dari launcher")
            self.assertEqual(await page.evaluate("sessionStorage.length"), 0)
            await expect(page.locator("#entry")).to_be_visible()
            await change_hash(await mint("76561197960267639"))
            await expect(page.locator("#name")).to_have_value("RivalFC")
            self.assertEqual(len(exchanges), 6)
            await page.route("**/me/profile", lambda r: r.fulfill(status=429, json={"ok": False}))
            await page.reload()
            await expect(page.locator("#notice")).to_have_text("Coba lagi sebentar")
            await page.unroute("**/me/profile")
            await page.clock.install()
            await page.reload()
            await expect(page.locator("#name")).to_have_value("RivalFC")
            await page.clock.fast_forward(3_601_000)
            await expect(page.locator("#notice")).to_have_text("Buka lagi dari launcher")
            self.assertEqual(await page.evaluate("sessionStorage.length"), 0)
            await browser.close()


if __name__ == "__main__":
    unittest.main()
