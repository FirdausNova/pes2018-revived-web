"""Exercise the static account pages against a disposable game-server fixture."""
import asyncio
import functools
import http.server
import os
import secrets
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
    def serve_site(self):
        files = functools.partial(StaticFiles, directory=str(ROOT / "dist"))
        web = http.server.ThreadingHTTPServer(("127.0.0.1", 0), files)
        threading.Thread(target=web.serve_forever, daemon=True).start()
        self.addCleanup(web.server_close)
        self.addCleanup(web.shutdown)
        origin = f"http://127.0.0.1:{web.server_port}"
        api = f"http://127.0.0.1:{self.http.bound_port}/api/web/v1"
        self.cfg.web_cors_origins = [origin]
        return origin, api

    async def test_avatar(self):
        import base64
        from tests.test_profile_avatar import _make_gif

        self.cfg.avatars_dir = str(Path(self._tmp.name) / "avatars")
        origin, api = self.serve_site()
        player_id = "76561197960267366"
        user = self.db.get_or_create_account("110000100000666", steam_id=player_id)
        self.db.create_player(user, "Nova")
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(channel=os.getenv("TEST_BROWSER", "msedge"))
            page = await browser.new_page(reduced_motion="reduce", viewport={"width": 360, "height": 740})
            await page.route("**/config.json", lambda r: r.fulfill(json={"apiBaseUrl": api}))
            response = await page.request.post(api + "/auth/code", data={"steam_id": player_id})
            await page.goto(origin + "/id/account/#code=" + (await response.json())["code"])
            await page.click("#avatar-open")
            await expect(page.locator("#avatar-pick")).to_be_visible()
            await expect(page.locator("#avatar-delete")).to_be_hidden()
            self.assertTrue(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
            photo = page.locator("#avatar dialog img")
            alert = page.locator("#toast-message")

            async def choose(data, kind):
                await page.set_input_files("#avatar input", {
                    "name": "sample." + kind, "mimeType": "image/" + kind, "buffer": data
                })

            async def upload():
                async with page.expect_response("**/me/avatar") as result:
                    await page.click("#avatar-save")
                return await result.value

            gif = _make_gif(frames=2, comment=b"keep original")
            await choose(gif, "png")
            await expect(alert).to_contain_text("Hanya admin")
            await expect(page.locator("#avatar-save")).to_be_hidden()
            await choose(b"not an image", "jpeg")
            await expect(alert).to_contain_text("Pilih PNG")
            for kind in ("png", "jpeg"):
                encoded = await page.evaluate("""kind => {
                    const c = document.createElement('canvas')
                    c.width = 800
                    c.height = 400
                    const ctx = c.getContext('2d')
                    ctx.fillStyle = 'lime'
                    ctx.fillRect(0,0,800,400)
                    ctx.fillStyle = 'red'
                    ctx.fillRect(200,0,200,400)
                    ctx.fillStyle = 'blue'
                    ctx.fillRect(400,0,200,400)
                    return c.toDataURL('image/'+kind).split(',')[1]
                }""", kind)
                data = base64.b64decode(encoded)
                if kind == "jpeg":
                    # EXIF orientation 6 rotates the red left half to the top.
                    exif = bytes.fromhex("ffe1002245786966000049492a0008000000010012010300010000000600000000000000")
                    data = data[:2] + exif + data[2:]
                await choose(data, kind)
                await expect(page.locator("#avatar-save")).to_be_visible()
                self.assertTrue(await photo.evaluate("""async (img,kind) => {
                    await img.decode()
                    const ctx = document.createElement('canvas').getContext('2d')
                    ctx.drawImage(img,0,0,100,100)
                    const pixel = (x,y)=>ctx.getImageData(x,y,1,1).data
                    return img.naturalWidth===512 && img.naturalHeight===512 &&
                        pixel(5,5)[0]>240 && pixel(95,95)[2]>240 &&
                        pixel(95,5)[kind==='jpeg' ? 0 : 2]>240
                }""", kind))
                result = await upload()
                self.assertEqual(result.status, 200)
                meta = (await result.json())["avatar"]
                self.assertEqual((meta["width"],meta["height"]), (512,512))
                await expect(alert).to_contain_text("diperbarui")
                await page.reload()
                await expect(page.locator("#avatar-open img")).to_be_visible()
                await page.click("#avatar-open")
                await expect(photo).to_be_visible()
                await photo.evaluate("img=>img.decode()")
                await choose(data, kind)
                await page.click("#avatar-cancel")
                await expect(photo).to_have_attribute("src", api + "/assets/avatar/" + meta["url"].split("/")[-1])

            self.db.admin_set_account_role(user, "admin")
            await page.set_viewport_size({"width": 1440, "height": 900})
            await page.goto(origin + "/account/")
            await page.click("#tab-overview")
            await page.keyboard.press("ArrowRight")
            await expect(page.locator("#tab-edit")).to_be_focused()
            await page.click("#edit-avatar")
            await expect(page.locator("#avatar-gif")).to_be_visible()
            await page.keyboard.press("Escape")
            await expect(page.locator("#avatar dialog")).to_be_hidden()
            await expect(page.locator("#edit-avatar")).to_be_focused()
            await page.click("#edit-avatar")
            await choose(_make_gif(frames=61), "gif")
            self.assertEqual((await upload()).status, 400)
            await expect(alert).to_contain_text("60 frames")
            await page.click("#avatar-cancel")
            await choose(gif, "gif")
            result = await upload()
            self.assertEqual(result.request.post_data_buffer, gif)
            self.assertEqual(result.status, 200)
            await expect(alert).to_contain_text("updated")
            await page.click("#avatar-open")
            page.once("dialog", lambda dialog: dialog.accept())
            await page.click("#avatar-delete")
            await expect(alert).to_contain_text("removed")
            await page.reload()
            await page.click("#avatar-open")
            await expect(page.locator("#avatar-pick")).to_be_visible()
            await expect(photo).to_be_hidden()
            await expect(page.locator("#avatar-delete")).to_be_hidden()
            await browser.close()


    async def test_password(self):
        origin, api = self.serve_site()
        player_id = "76561197960267366"
        user = self.db.get_or_create_account("110000100000666", steam_id=player_id)
        self.db.create_player(user, "Ritmada")
        first, second = secrets.token_urlsafe(16), secrets.token_urlsafe(16)
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(channel=os.getenv("TEST_BROWSER", "msedge"))
            page = await browser.new_page(reduced_motion="reduce")
            await page.route("**/config.json", lambda r: r.fulfill(json={"apiBaseUrl": api}))
            await page.set_viewport_size({"width": 390, "height": 844})
            await page.goto(origin + "/id/account/")
            await expect(page.locator("#login")).to_be_visible()
            await expect(page.locator("#login a")).to_have_text("Belum punya password?")

            async def toggle(field, show, hide):
                control = page.locator(f'button[aria-controls="{field}"]')
                target = page.locator("#" + field)
                await expect(target).to_have_attribute("type", "password")
                await expect(control).to_have_attribute("aria-label", show)
                await target.focus()
                await page.keyboard.press("Tab")
                await expect(control).to_be_focused()
                await page.keyboard.press("Space")
                await expect(target).to_have_attribute("type", "text")
                await expect(control).to_have_attribute("aria-label", hide)
                await page.keyboard.press("Enter")
                await expect(target).to_have_attribute("type", "password")

            await toggle("login-password", "Tampilkan password", "Sembunyikan password")
            release = asyncio.Event()

            async def offline(route):
                await release.wait()
                await route.abort()

            await page.route("**/auth/login", offline)
            await page.fill("#login-name", "ritmada")
            await page.fill("#login-password", first)
            submit = page.locator("#login .action")
            await submit.click()
            await expect(submit).to_be_disabled()
            await expect(submit).to_have_text("Memproses...")
            release.set()
            alert = page.locator("#toast-message")
            await expect(alert).to_contain_text("Server tidak bisa dihubungi")
            await expect(alert).to_be_in_viewport(ratio=1)
            await expect(submit).to_be_enabled()
            await expect(alert).to_have_attribute("role", "alert")
            await page.get_by_role("button", name="Tutup notifikasi").click()
            await expect(page.locator("#toast")).to_be_hidden()
            await page.unroute("**/auth/login")

            async def login(password):
                await page.fill("#login-name", "ritmada")
                await page.fill("#login-password", password)
                async with page.expect_response("**/auth/login") as response:
                    await page.click("#login .action")
                return (await response.value).status

            async def save(password, current=None, confirm=None):
                if current:
                    await page.fill("#current-password", current)
                await page.fill("#new-password", password)
                await page.fill("#confirm-password", confirm or password)
                await page.click("#password-form .action")

            async def check_storage():
                self.assertTrue(await page.evaluate("""values => {
                    const stored = JSON.stringify([sessionStorage, localStorage, location.href])
                    return !values.some(value => stored.includes(value)) && localStorage.length === 0
                }""", [first, second]))

            self.assertEqual(await login(first), 401)
            await expect(page.locator("#toast-message")).to_have_text("Nama pemain atau password salah.")
            response = await page.request.post(api + "/auth/code", data={"steam_id": player_id})
            await page.goto(origin + "/id/account/#code=" + (await response.json())["code"])
            await page.click("#tab-security")
            await expect(page.locator("#password-title")).to_have_text("Buat password")
            await expect(page.locator("#current-password")).to_be_hidden()
            self.assertTrue(await page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
            await toggle("new-password", "Tampilkan password baru", "Sembunyikan password baru")
            await toggle("confirm-password", "Tampilkan konfirmasi password baru", "Sembunyikan konfirmasi password baru")
            await save(first[:7])
            await expect(page.locator("#toast-message")).to_contain_text("8–128")
            await expect(page.locator("#toast-message")).to_be_in_viewport(ratio=1)
            await expect(page.locator("#new-password")).to_have_attribute("aria-invalid", "true")
            await save(first, confirm=second)
            await expect(page.locator("#confirm-password")).to_have_attribute("aria-invalid", "true")
            await expect(page.locator("#toast-message")).to_contain_text("tidak cocok")
            await page.route("**/me/password", lambda r: r.fulfill(
                status=403, json={"ok": False, "error": {"code": "PASSWORD_SETUP_REQUIRES_LAUNCHER"}}
            ))
            await save(first)
            await expect(page.locator("#toast-message")).to_contain_text("Setelan → Profil")
            await page.unroute("**/me/password")
            await page.route("**/me/password", lambda r: r.fulfill(status=429, json={"ok": False}))
            await save(first)
            await expect(page.locator("#toast-message")).to_contain_text("15 menit")
            await page.unroute("**/me/password")
            await save(first)
            await expect(page.locator("#toast-message")).to_contain_text("berhasil dibuat")
            await expect(page.locator("#password-title")).to_have_text("Ganti password")
            await check_storage()
            await page.reload()
            await page.click("#tab-security")
            await expect(page.locator("#current-password")).to_be_visible()
            await page.set_viewport_size({"width": 1440, "height": 900})
            async with page.expect_response("**/auth/logout"):
                await page.click("#logout")
            await page.goto(origin + "/account/")
            self.assertEqual(await login(first), 200)
            await page.click("#tab-security")
            await expect(page.locator("#password-title")).to_have_text("Change password")
            await expect(page.locator("#toast-message")).to_contain_text("successfully")
            await toggle("current-password", "Show current password", "Hide current password")
            await save(second, current=second)
            await expect(page.locator("#toast-message")).to_contain_text("incorrect")
            await expect(page.locator("#player")).to_be_visible()
            self.assertTrue(await page.evaluate(
                """Array.from(document.querySelectorAll('input[type=password]')).every(input => !input.value)"""
            ))
            await save(second, current=first)
            await expect(page.locator("#toast-message")).to_contain_text("Password changed")
            self.assertEqual(await page.evaluate("sessionStorage.length"), 0)
            self.assertEqual(await login(first), 401)
            self.assertEqual(await login(second), 200)
            await expect(page.locator("#player-name")).to_be_visible()
            await check_storage()
            await page.click("#logout")
            await page.route("**/auth/login", lambda r: r.fulfill(
                status=429, headers={"Retry-After": "42", "Access-Control-Expose-Headers": "Retry-After"}, json={"ok": False}
            ))
            self.assertEqual(await login(second), 429)
            await expect(page.locator("#toast [role=timer]")).to_have_text("0:42")
            await expect(page.locator("#toast [role=timer]")).to_have_text("0:41")
            await page.keyboard.press("Escape")
            await expect(page.locator("#toast")).to_be_hidden()
            await browser.close()

    async def test_handoff(self):
        origin, api = self.serve_site()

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
                await expect(page.locator("#player-name")).to_be_visible()
                self.assertFalse(await page.evaluate("Boolean(location.hash)"))
                await expect(page.locator("#recent")).to_contain_text("2 : 1")
                await page.click("#edit-link")
                await expect(page.locator("#tab-edit")).to_have_attribute("aria-selected","true")
                await page.fill("#name", "⚽")
                await page.click("#rename button")
                await expect(page.locator("#toast")).to_have_attribute("data-kind", "error")
                self.assertTrue(await page.evaluate("""() => {
                    const box = document.querySelector('#toast').getBoundingClientRect()
                    return box.top > document.querySelector('header').getBoundingClientRect().bottom &&
                        box.left > innerWidth - box.right &&
                        innerWidth - box.right >= 12 && innerWidth - box.right <= 28
                }"""))
                await page.fill("#name", name)
                await page.click("#rename button")
                await expect(page.locator("#player-name")).to_have_text(name)
                await expect(page.locator("#toast")).to_have_attribute("data-kind", "success")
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
                await expect(page.locator("#toast-message")).to_have_text(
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
            await expect(page.locator("#player-name")).to_be_visible()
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
                expected = {
                    429: "Terlalu banyak percobaan. Coba lagi dalam 1 menit.",
                    503: "Server tidak tersedia. Coba lagi sebentar.",
                    None: "Server tidak bisa dihubungi. Coba lagi sebentar.",
                }[status]
                await expect(page.locator("#toast-message")).to_have_text(expected)
                self.assertTrue(await page.evaluate(
                    "!!window.originalSession && window.originalSession === sessionStorage.getItem('revived.session')"
                ))
                await page.unroute("**/auth/exchange", interrupt)

            await page.evaluate("delete window.originalSession")
            await change_hash(await mint("76561197960267639"))
            await expect(page.locator("#name")).to_have_value("RivalFC")
            self.assertEqual(len(exchanges), 5)
            await page.route("**/me/name", lambda r: r.fulfill(status=401, json={"ok": False}))
            await page.click("#tab-edit")
            await page.fill("#name", "NewName")
            await page.click("#rename button")
            await expect(page.locator("#toast-message")).to_have_text("Sesi berakhir. Silakan masuk lagi.")
            self.assertEqual(await page.evaluate("sessionStorage.length"), 0)
            await expect(page.locator("#entry")).to_be_visible()
            await change_hash(await mint("76561197960267639"))
            await expect(page.locator("#name")).to_have_value("RivalFC")
            self.assertEqual(len(exchanges), 6)
            await page.route("**/me/profile", lambda r: r.fulfill(status=429, json={"ok": False}))
            await page.reload()
            await expect(page.locator("#notice")).to_contain_text("Terlalu banyak percobaan")
            await page.unroute("**/me/profile")
            await page.clock.install()
            await page.reload()
            await expect(page.locator("#name")).to_have_value("RivalFC")
            await page.clock.fast_forward(3_601_000)
            await page.clock.fast_forward(10_000)
            await expect(page.locator("#toast")).to_be_visible()
            await expect(page.locator("#toast-message")).to_have_text("Sesi berakhir. Silakan masuk lagi.")
            self.assertEqual(await page.evaluate("sessionStorage.length"), 0)
            await browser.close()


if __name__ == "__main__":
    unittest.main()
