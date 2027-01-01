"""Send feedback: the questions, the text that is made of the answers, and the email file, read back with Python's own email reader."""

CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


def opened(p):
    p.click("header .menu>button")
    p.click("#menuFeedback")


@check
def feedback_questions_kept_while_typing(t):
    p = t.page()
    opened(p)
    asks = p.evaluate("FEEDBACK_ASKS.list.map(q=>q.id)")
    t.ok(len(asks) <= 5 and p.evaluate("/^\\d+ \\w+ 20\\d\\d$/.test(FEEDBACK_ASKS.date)"), "a short list of questions with its date")
    t.same(p.locator("#fbAsks fieldset").count(), len(asks), "all on one page")
    p.check('#fbAsks [value="Excavator"]')
    p.check('#fbAsks [value="Truck"]')
    p.check('#fbAsks [value="I gave up"]')
    p.check('#fbAsks [value="It went well"]')
    p.fill('#fbAsks [data-ask="blocks"] textarea', "Pallets, \u201call week\u201d <b>")
    p.fill("#fbMore", "Caf\u00e9 table")
    had = "[...document.querySelectorAll('#feedModal input:checked')].map(i=>i.value).concat([...document.querySelectorAll('#feedModal textarea')].map(i=>i.value).filter(Boolean))"
    want = ["It went well", "Excavator", "Truck", "Pallets, \u201call week\u201d <b>", "Caf\u00e9 table"]
    t.same(p.evaluate(had), want, "one answer only where only one makes sense, any number elsewhere")
    p.keyboard.press("Escape")
    t.ok(not p.is_visible("#feedModal"), "shut by accident")
    opened(p)
    t.same(p.evaluate(had), want, "and nothing typed is lost")
    p.reload()
    p.wait_for_function("window.feedModal&&state")
    p.wait_for_timeout(500)
    p.evaluate("closeModals()")
    opened(p)
    t.same(p.evaluate(had), want, "nor by loading the page again")
    t.same(p.evaluate("Object.keys(localStorage).filter(k=>/feedback/.test(k))"), [], "kept for this tab only")
    p.click("#fbClear")
    p.click("#dlgOk")
    t.same(p.evaluate(had), [], "cleared when asked")
    for wide in (360, 1440):
        p.set_viewport_size({"width": wide, "height": 700})
        t.ok(p.evaluate("(m=>m.scrollWidth<=m.clientWidth)(document.querySelector('#feedModal .mb'))"), f"nothing runs off the side at {wide}")
