# Clicks through real workflows in the browser and screenshots each result.
import sys, os
from playwright.sync_api import sync_playwright

BASE = sys.argv[1]; OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
log = []

def login(b, user, w=1366):
    ctx = b.new_context(viewport={"width": w, "height": 900})
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE + "/login")
    pg.fill("input[autocomplete=username]", user); pg.fill("input[type=password]", "Mrv@2026"); pg.click("button[type=submit]")
    pg.wait_for_selector(".side")
    return ctx, pg, errs

def nav(pg, path):
    pg.evaluate(f"window.history.pushState({{}}, '', '{path}'); window.dispatchEvent(new PopStateEvent('popstate'))"); pg.wait_for_timeout(900)

def toast(pg):
    try: return pg.wait_for_selector(".toast", timeout=5000).inner_text()
    except Exception: return "(no toast)"

with sync_playwright() as p:
    b = p.chromium.launch()
    # 1. Faculty: missed attendance -> enter now -> save
    ctx, pg, errs = login(b, "fac.mrtc1")
    nav(pg, "/attendance"); pg.click("text=Missed attendance"); pg.wait_for_timeout(700)
    pg.click("text=Enter now >> nth=0"); pg.wait_for_selector(".att-grid")
    pg.click(".att >> nth=1"); pg.click(".att >> nth=4")
    pg.screenshot(path=f"{OUT}/f1_attendance_sheet.png")
    pg.click("text=Save attendance"); log.append(("faculty save attendance", toast(pg)))
    # QR attendance from My classes on a past date is disabled; open today's class if any
    nav(pg, "/ai"); pg.select_option(".card-h select", index=1); pg.click("text=Generate"); pg.wait_for_selector("#qp", timeout=8000)
    pg.screenshot(path=f"{OUT}/f2_question_paper.png"); log.append(("faculty question paper", "ok"))
    log.append(("faculty page errors", errs)); ctx.close()

    # 2. Accounts student pays exam fee online (student view) with failure then success
    ctx, pg, errs = login(b, "MRV25BDS002")
    nav(pg, "/fees"); pg.click("text=Pay online >> nth=0"); pg.wait_for_selector(".modal")
    pg.fill(".modal input:not([type=number])", "demo@fail"); pg.click(".modal button.btn.primary")
    pg.wait_for_selector(".modal .alert.err"); log.append(("payment failure path", pg.inner_text(".modal .alert.err")[:90]))
    pg.fill(".modal input:not([type=number])", "student@okaxis"); pg.click(".modal button.btn.primary")
    pg.wait_for_selector("#receipt", timeout=8000); pg.screenshot(path=f"{OUT}/f3_receipt.png"); log.append(("payment success -> receipt", "ok"))
    pg.click(".modal .x"); nav(pg, "/exams"); pg.wait_for_timeout(500); pg.screenshot(path=f"{OUT}/f4_student_exams.png")
    log.append(("student page errors", errs)); ctx.close()

    # 3. Student topper: hall ticket, AI notebook, mock interview, Ask STAG
    ctx, pg, errs = login(b, "MRV25MBBS002")
    nav(pg, "/exams"); pg.click("text=Hall ticket >> nth=0"); pg.wait_for_selector("#hallticket"); pg.screenshot(path=f"{OUT}/f5_hallticket.png"); pg.click(".modal .x")
    nav(pg, "/ai")
    pg.fill("input[placeholder^='e.g. Data']", "OS notes")
    pg.fill("textarea", "An operating system manages hardware resources and provides services to programs. A process is a program in execution with its own address space. Threads are lightweight units of execution that share the memory of their process. The scheduler decides which process runs next using algorithms such as round robin and shortest job first. Deadlock occurs when processes wait for each other forever; it requires mutual exclusion, hold and wait, no preemption and circular wait. Virtual memory lets programs use more memory than physically available by paging to disk. Paging divides memory into fixed size frames to avoid external fragmentation.")
    pg.click("text=Create notebook"); pg.wait_for_selector("text=Generate summary")
    pg.click("text=Generate summary"); pg.wait_for_timeout(800)
    pg.click("role=tab[name='Quiz']"); pg.click("text=Generate quiz"); pg.wait_for_selector(".quiz"); pg.click(".quiz .opt >> nth=0"); pg.wait_for_timeout(300)
    pg.screenshot(path=f"{OUT}/f6_ai_quiz.png")
    pg.click("role=tab[name='Chat with document']"); pg.fill("input[placeholder^='e.g. What']", "What is deadlock?"); pg.click("form:has(input[placeholder^='e.g. What']) button"); pg.wait_for_timeout(1000)
    pg.screenshot(path=f"{OUT}/f7_doc_chat.png")
    pg.click("role=tab[name='Mock interview']"); pg.click("text=Start interview"); pg.wait_for_selector("textarea")
    pg.fill("textarea", "I am a computer science student. I built an attendance app in React because our class used paper registers, and it reduced the time to take attendance by 70% for my section.")
    pg.click("text=Submit answer"); pg.wait_for_timeout(1000); pg.screenshot(path=f"{OUT}/f8_interview.png")
    pg.click("text=✦ Ask Qampus"); pg.click(".drawer .chip >> nth=0"); pg.wait_for_timeout(1200); pg.screenshot(path=f"{OUT}/f9_ask.png")
    log.append(("student AI errors", errs)); ctx.close()

    # 4. Exam cell: condone, seating, open marks entry, enter marks, validation
    ctx, pg, errs = login(b, "coe")
    nav(pg, "/exams"); pg.click("text=Condone >> nth=0"); log.append(("condone", toast(pg)))
    pg.click("role=tab[name='Seating']"); pg.click("text=Generate seating"); log.append(("seating", toast(pg))); pg.wait_for_timeout(800)
    pg.screenshot(path=f"{OUT}/f10_seating.png")
    nav(pg, "/evaluation"); pg.click("text=Open marks entry"); log.append(("open marks", toast(pg))); pg.wait_for_timeout(800)
    pg.click("role=tab[name='Marks entry']"); pg.wait_for_selector("table.marks")
    ins = pg.query_selector_all("table.marks input[type=number]")
    for i, el in enumerate(ins): el.fill(str(28 if i % 2 == 0 else 35))
    ins[0].fill("55")
    pg.click("text=Save marks"); pg.wait_for_timeout(700); log.append(("marks validation error", pg.inner_text(".alert.err")[:80] if pg.query_selector(".alert.err") else "none"))
    ins[0].fill("30"); pg.click("text=Save marks"); log.append(("marks saved", toast(pg))); pg.wait_for_timeout(500)
    pg.screenshot(path=f"{OUT}/f11_marks.png")
    pg.click("role=tab[name='Validation & verification']"); pg.wait_for_timeout(800); pg.screenshot(path=f"{OUT}/f12_validation.png")
    log.append(("examcell errors", errs)); ctx.close()

    # 5. Mobile dashboard
    ctx, pg, errs = login(b, "MRV25MBBS002", 390); pg.wait_for_timeout(800); pg.screenshot(path=f"{OUT}/f13_mobile.png"); ctx.close()

    # 6. Offline fallback: load page, kill API by blocking requests, reload data
    ctx, pg, errs = login(b, "admin")
    nav(pg, "/students"); pg.wait_for_timeout(800)
    ctx.route("**/api/**", lambda r: r.abort())
    nav(pg, "/"); nav(pg, "/students"); pg.wait_for_timeout(2500)
    pg.screenshot(path=f"{OUT}/f14_offline.png")
    log.append(("offline banner", bool(pg.query_selector(".offline")), "stale notice", bool(pg.query_selector(".stale"))))
    ctx.close(); b.close()
for l in log: print(l)
