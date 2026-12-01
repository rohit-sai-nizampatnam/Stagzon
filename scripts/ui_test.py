# Headless UI walkthrough: log in as each role, open every page, capture console errors + screenshots.
import sys, json
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3400"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/shots"
import os; os.makedirs(OUT, exist_ok=True)

ROLES = {
    "admin": ["/", "/students", "/academics", "/timetable", "/attendance", "/courses", "/exams", "/evaluation", "/results", "/fees", "/campus", "/placements", "/analytics", "/ai", "/notices", "/admin", "/profile"],
    "vc": ["/", "/analytics", "/ai"],
    "dean.mrtc": ["/", "/attendance", "/evaluation", "/analytics"],
    "fac.mrtc1": ["/", "/timetable", "/attendance", "/courses", "/evaluation", "/ai"],
    "coe": ["/", "/exams", "/evaluation", "/results"],
    "finance": ["/", "/fees"],
    "warden": ["/", "/campus"],
    "tpo": ["/", "/placements"],
    "MRV25RSE002": ["/", "/timetable", "/attendance", "/courses", "/exams", "/results", "/fees", "/campus", "/placements", "/ai", "/academics"],
    "p.MRV25RSE002": ["/", "/attendance", "/exams", "/fees"],
}
problems = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for user, pages in ROLES.items():
        ctx = b.new_context(viewport={"width": 1366, "height": 860})
        page = ctx.new_page()
        errs = []
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.goto(BASE + "/login")
        page.fill("input[autocomplete=username]", user)
        page.fill("input[type=password]", "Mrv@2026")
        page.click("button[type=submit]")
        page.wait_for_selector(".side", timeout=10000)
        for path in pages:
            page.evaluate(f"window.history.pushState({{}}, '', '{path}'); window.dispatchEvent(new PopStateEvent('popstate'))")
            page.wait_for_timeout(900)
            txt = page.inner_text(".content")
            if "Couldn't load" in txt or "unexpected error" in txt or "do not have access" in txt or "not found" in txt.lower()[:40]:
                problems.append(f"{user} {path}: {txt[:200]!r}")
            name = f"{user.replace('.', '_')}{path.replace('/', '_') or '_home'}.png"
            if user in ("admin", "MRV25RSE002", "fac.cse1", "examcell") or path == "/":
                page.screenshot(path=f"{OUT}/{name}", full_page=False)
        for e in errs:
            if "Failed to load resource" in e and "403" in e:  # expected: withheld hall tickets etc.
                continue
            problems.append(f"{user} console: {e[:200]}")
        ctx.close()
    # login page + mobile
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    pg = ctx.new_page(); pg.goto(BASE + "/"); pg.wait_for_timeout(600); pg.screenshot(path=f"{OUT}/login_mobile.png")
    ctx = b.new_context(viewport={"width": 1366, "height": 860})
    pg = ctx.new_page(); pg.goto(BASE + "/login"); pg.wait_for_timeout(600); pg.screenshot(path=f"{OUT}/login.png")
    pg.goto(BASE + "/"); pg.wait_for_timeout(1500); pg.screenshot(path=f"{OUT}/landing_full.png", full_page=True); pg.screenshot(path=f"{OUT}/landing.png")
    b.close()
print(json.dumps(problems, indent=1))
print("PROBLEMS:", len(problems))
