"""Use only with an isolated synthetic localhost build and synthetic preview admin."""
import os
import uuid
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:3411"
METRICS = BASE + "/api/metrics"
assert os.environ["DATABASE_URL"].split("@")[-1] == "127.0.0.1:55467/asl_preview"
assert os.environ["PREVIEW_ADMIN_EMAIL"].endswith("@example.test")
assert os.environ["NEXT_PUBLIC_ANALYTICS_ENV"] == "preview"
assert not os.getenv("DIRECT_URL")


def ga_failures(admin):
    cards = {
        "overview": ["إجمالي المستخدمين في الفترة", "الزوّار النشطون", "زوّار جدد", "الجلسات", "مشاهدات الصفحات", "متوسط التفاعل بالثواني للجلسة"],
        "visitors": ["النشطون اليوم", "النشطون آخر ٧ أيام", "النشطون آخر ٣٠ يومًا", "النشطون عبر التاريخ"],
        "events": ["فتح صفحات القراءة", "نقرات تحميل PDF"],
        "realtime": ["نشطون خلال ٣٠ دقيقة"],
    }
    lists = {"sources": ["مصادر الزيارات (الجلسات)", "المصادر التفصيلية"], "countries": ["النشطون حسب الدولة"]}
    charts = {"daily": ["الزوّار النشطون يوميًا", "مشاهدات الصفحات يوميًا"],
              "dailyEvents": ["فتح صفحات القراءة يوميًا", "نقرات تحميل PDF يوميًا"]}
    admin.goto(BASE + "/admin/analytics")
    admin.get_by_text("عرض بيانات اصطناعية", exact=True).click()
    admin.locator("#visitors-heading").wait_for()

    def intercept(route):
        if "source=ga4" not in route.request.url:
            return route.fallback()
        body = route.fetch().json()
        ga = body["ga4"]["data"]
        ga["partialFailures"] = [failure] if failure else []
        if not failure:
            ga["realtimeActiveUsers"] = ga["engagementPerSession"] = 0
            for key in ["overview", "visitors"]:
                ga[key] = dict.fromkeys(ga[key], 0)
            for key in ["countries","rawSources","sources"]:
                ga[key] = []
        route.fulfill(json=body)

    admin.route("**/api/admin/analytics?*", intercept)
    for failure in [*cards, *lists, *charts, ""]:
        with admin.expect_response(lambda r: "source=ga4" in r.url):
            admin.get_by_role("button", name="تحديث", exact=True).click()
        admin.locator("#visitors-heading").wait_for()
        admin.locator("#comments-stats").wait_for()
        admin.get_by_text("التفاعل مع الكتاب", exact=True).wait_for()
        for key, names in cards.items():
            for name in names:
                value = admin.get_by_text(name, exact=True).last.locator("../p").first.inner_text()
                if not failure:
                    assert value == "0", (key, name, value)
                else:
                    assert (value == "غير متاح") == (key == failure), (failure, name, value)
        for key, names in lists.items():
            for name in names:
                box = admin.get_by_role("heading", name=name, exact=True).locator("..")
                assert ("غير متاح" in box.inner_text()) == (failure == key)
                if failure == key:
                    assert not box.locator("li").count()
        for key, names in charts.items():
            for name in names:
                assert admin.get_by_text(name, exact=True).count() == int(failure != key)
        print("GA4 UI", failure or "true zero", "passed")


def events(page, admin):
    sent = []
    page.on("request", lambda r: sent.append(r.post_data_json) if r.url == METRICS else None)
    page.goto(BASE + "/1/1-1")
    page.get_by_text("قياس محلي فقط", exact=True).wait_for()
    assert not sent
    page.get_by_text("قياس محلي فقط", exact=True).click()
    page.wait_for_timeout(500)
    assert sum(e["kind"] == "open" for e in sent) == 1
    page.locator('[data-passage^="1-1-3:"]').first.evaluate("e=>e.scrollIntoView({block:'center'})")

    def total(kind):
        return admin.evaluate("""async k=>{
          const day=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Damascus"}).format(new Date());
          const r=await fetch('/api/admin/reading?start='+day+'&end='+day);
          if(!r.ok)throw Error(String(r.status));
          return (await r.json()).totals[k]||0;
        }""",kind)

    def send(event):
        return page.evaluate("""async e=>(await fetch('/api/metrics',{method:'POST',
          headers:{'Content-Type':'application/json','X-ASL-Consent':'v1'},body:JSON.stringify(e)})).status""",event)

    for _ in range(2):
        page.wait_for_timeout(2500)
        page.evaluate("""()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('pagehide'));
          window.dispatchEvent(new Event('pagehide'));}""")
        page.wait_for_timeout(300)
        flush = [e for e in sent if e["kind"] == "active"]
        assert len(flush) == 1 and 2 <= flush[0]["amount"] <= 4, flush
        seconds = total("active")
        assert send(flush[0]) == 204 and total("active") == seconds
        sent.clear()
        page.evaluate("delete document.hidden")
        page.evaluate("window.dispatchEvent(new Event('focus'))")
        page.wait_for_timeout(550)
        assert not any(e["kind"] == "open" for e in sent)
    page.wait_for_timeout(2100)
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide',{bubbles:true}))")
    page.wait_for_timeout(350)
    assert 1 <= sum(e["amount"] for e in sent if e["kind"] == "active") <= 4, sent
    page.evaluate("window.dispatchEvent(new Event('focus'))")
    page.wait_for_timeout(650)
    print("visibility, repeated pagehide, remount and active receipt passed")
    start = total("selection")
    page.evaluate("""()=>{const t=document.createTreeWalker(document.querySelector('[data-passage^="1-1-3:"]'),NodeFilter.SHOW_TEXT).nextNode();
      getSelection().setBaseAndExtent(t,0,t,Math.min(4,t.length))}""")
    with page.expect_response(lambda r:r.url == METRICS and r.request.post_data_json["kind"]=="selection"):
        page.keyboard.press("Control+c")
    copies = [e for e in sent if e["kind"] == "selection"]
    assert len(copies)==1 and send(copies[0])==204 and total("selection")==start+1
    before = [total(k) for k in ("search","searchOpen")]
    page.keyboard.press("Control+k")
    field=page.locator('[role=dialog] input').first
    field.fill("1.2.5")
    page.locator("[role=listbox]").first.wait_for()
    page.wait_for_timeout(1200)
    search, = [e for e in sent if e["kind"]=="search"]
    assert search["span"]=="other" and send(search)==204
    orphan = dict(search,kind="searchOpen",id=str(uuid.uuid4()))
    assert send(orphan)==409 and total("searchOpen")==before[1]
    with page.expect_response(lambda r:r.url==METRICS and r.request.post_data_json["kind"]=="searchOpen"):
        field.press("Enter")
    page.wait_for_url(BASE+"/1/1-2#1-2-5")
    opened, = [e for e in sent if e["kind"]=="searchOpen" and e["id"]==search["id"]]
    assert send(opened)==204
    assert [total(k) for k in ("search","searchOpen")]==[n+1 for n in before]
    print("copy, linked search, orphan rejection, duplicate receipts passed")
    page.get_by_text("إيقاف القياس ومراجعة الخصوصية",exact=True).click()
    page.get_by_text("قياس محلي فقط",exact=True).wait_for()
    sent.clear()
    page.wait_for_timeout(1300)
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    page.wait_for_timeout(300)
    assert not sent
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
    page.get_by_text("قياس محلي فقط",exact=True).click()
    page.wait_for_timeout(500)
    assert sum(e["kind"]=="open" for e in sent)==1
    print("revocation and renewed consent passed")


with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path="/usr/bin/chromium")
    errors=[]
    admin=browser.new_page()
    guest=browser.new_page()
    for tab in (admin,guest):
        tab.set_default_timeout(10000)
        tab.on("pageerror",lambda e: errors.append(str(e)))
        tab.route("**/*",lambda r:r.continue_() if r.request.url.startswith(BASE+"/") else r.abort())
    admin.goto(BASE)
    assert admin.evaluate("""async input=>(await fetch('/api/auth/login',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})).ok""",
      dict(email=os.environ["PREVIEW_ADMIN_EMAIL"],password=os.environ["PREVIEW_ADMIN_PASSWORD"]))
    ga_failures(admin)
    guest.bring_to_front()
    events(guest,admin)
    assert not errors,errors
    browser.close()
