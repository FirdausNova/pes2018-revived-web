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
            for route, width, name in [("/id/account", 1440, "José"), ("/account", 390, "Fútbol")]:
                await page.set_viewport_size({"width": width, "height": 900})
                # Simulate the launcher's request. The site itself never requests a code.
                response = await page.request.post(api + "/auth/code", data={"steam_id": player_id})
                self.assertEqual(response.status, 200)
                link = origin + route + "#code=" + (await response.json())["code"]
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
            await browser.close()


if __name__ == "__main__":
    unittest.main()
