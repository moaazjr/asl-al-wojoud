"""Run with Playwright and Chromium against a localhost build with both opt-in flags."""
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3411"
ME = BASE + "/api/auth/me"
ADMIN = {"user": {"id": "test", "name": "Test Admin", "role": "admin"}}


def run(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(6000)
    events, google, pending, errors = [], [], [], []
    mode = "guest"

    def route(r):
        url = r.request.url
        if not url.startswith(BASE + "/"):
            if "google" in url:
                google.append(url.split("?")[0])
            return r.abort()
        if url == ME:
            if mode == "fail":
                return r.abort()
            if mode == "hold":
                pending.append(r)
                return
            return r.fulfill(json=ADMIN if mode == "admin" else {"user": None})
        if url == BASE + "/api/auth/logout":
            return r.fulfill(json={"ok": True})
        if url == BASE + "/api/metrics":
            events.append(r.request.post_data_json["kind"])
            return r.fulfill(status=204)
        r.continue_()

    page.route("**/*", route)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/1/1-1")
    button = lambda name: page.get_by_text(name, exact=True).first
    consent = page.locator('aside[aria-label="خصوصية القياس"]')
    consent.wait_for()
    assert consent.locator("button").count() == 4
    assert consent.evaluate("e => e.scrollWidth <= e.clientWidth")
    button("رفض القياس").click()
    page.reload()
    page.wait_for_timeout(600)
    assert not events and not google and not consent.is_visible()
    button("إيقاف القياس ومراجعة الخصوصية").click()
    consent.wait_for()
    button("قياس محلي فقط").click()
    page.wait_for_timeout(500)
    assert events.count("open") == 1 and not google
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    page.wait_for_timeout(500)
    assert events.count("open") == 1
    page.context.set_offline(True)
    page.wait_for_timeout(300)
    events.clear()
    button("نسخ المرجع العلمي").click()
    page.wait_for_timeout(300)
    assert not events
    mode = "fail"
    page.context.set_offline(False)
    page.evaluate("localStorage.setItem('asl.analytics.v1','both')")
    page.reload()
    page.wait_for_timeout(600)
    button("نسخ المرجع العلمي").click()
    page.wait_for_timeout(300)
    assert not events and not google and not consent.is_visible()
    mode = "hold"
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    page.wait_for_timeout(400)
    assert pending and not events and not google
    mode = "admin"
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    menu = page.locator("button").filter(has_text="Test Admin").first
    menu.wait_for()
    pending.pop().fulfill(json={"user": None})
    page.wait_for_timeout(400)
    menu.click()
    mode = "hold"
    button("تسجيل الخروج").click()
    page.wait_for_timeout(500)
    assert pending and not events and not google
    pending.pop().fulfill(json={"user": None})
    page.wait_for_timeout(700)
    assert events.count("open") == 1 and len(google) == 1
    assert not errors, errors
    page.close()
    print(width, "consent, renewal, offline, failure, stale response, admin and logout passed")


with sync_playwright() as pw:
    chromium = pw.chromium.launch(executable_path="/usr/bin/chromium")
    for size in (390, 1440):
        run(chromium, size)
    chromium.close()
