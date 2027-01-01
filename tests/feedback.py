"""Send feedback: the questions, the text that is made of the answers, and the email file, read back with Python's own email reader."""
import email
import email.policy
import json
import re
import urllib.parse

from common import ROOT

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


LONG = "word " * 300 + "x" * 1500
TYPED = {"machines": "Caf\u00e9 \u201cquoted\u201d \u4e2d\u6587 \U0001f69c = =?utf-8?q?no?= \\ \"plain\"", "blocks": LONG, "boss": "\r\nBcc: someone\r\n\r\n.\nFrom: me\n--=_part"}


def answered(p):
    opened(p)
    p.check('#fbAsks [value="Excavator"]')
    for k, v in TYPED.items():
        p.fill(f'#fbAsks [data-ask="{k}"] textarea', v)
    p.click("#fbNext")


def made(p):
    """The file that the button downloads"""
    with p.expect_download() as d:
        p.click("#fbFile")
    return d.value.suggested_filename, open(d.value.path(), "rb").read()


def well_made(t, raw):
    lines = raw.split(b"\r\n")
    t.ok(not any(b"\n" in l or b"\r" in l for l in lines), "every line ends with CRLF")
    t.ok(max(map(len, lines)) <= 78 and max(raw) < 128, "no line is long, and plain letters only")
    m = email.message_from_bytes(raw, policy=email.policy.default)
    t.same([x.defects for x in m.walk()], [[] for _ in m.walk()], "nothing wrong in it")
    return m


@check
def feedback_email_reads_back(t):
    p = t.page()
    answered(p)
    shown = p.inner_text("#fbText")
    name, raw = made(p)
    t.ok(re.fullmatch(r"Layout_Planner_feedback_\d{4}-\d\d-\d\d\.eml", name), name)
    m = well_made(t, raw)
    t.same(list(m.keys()), ["To", "Subject", "X-Unsent", "MIME-Version", "Content-Type", "Content-Transfer-Encoding"], "only these headings, whatever was typed")
    t.same([str(m["To"]), m["X-Unsent"]], ["", "1"], "to nobody yet, and not sent")
    t.ok(re.fullmatch(r"Layout Planner feedback, \d+ \w+ \d{4}", m["Subject"]), m["Subject"])
    body = m.get_content()
    t.same(body.replace("\r\n", "\n").rstrip("\n"), p.evaluate("feedbackText()"), "the text comes back letter for letter")
    t.same(shown.split(), body.split(), "and is what was shown before")
    for v in (TYPED["machines"], LONG.strip(), "  Bcc: someone"):
        t.ok(v in body, v[:30])
    heads = [l for l in body.splitlines() if re.match(r"\d\. |About the app$", l)]
    t.same(heads, p.evaluate("[...FEEDBACK_ASKS.list.map((q,i)=>`${i+1}. ${q.ask}`),`${FEEDBACK_ASKS.list.length+1}. Anything else?`,'About the app']"), "the same headings in the same order")
    t.ok("Ticked: Excavator\n" in body.replace("\r\n", "\n"), "what was ticked")
    # which build: anyone can work it out from the page
    code = (ROOT / "index.html").read_bytes().decode("utf-8").split("<script>", 1)[1].split("</script>", 1)[0].encode("utf-16-le")
    h = 0x811C9DC5
    for a, b in zip(code[::2], code[1::2]):
        h = ((h ^ (a | b << 8)) * 0x01000193) & 0xFFFFFFFF
    t.ok(f"build {h:08x}" in body, "says which build it came from")


@check
def feedback_headings_cannot_be_added_to(t):
    p = t.page()
    for v in ("Plain", "a\r\nBcc: x", "a\nBcc: x", "a\u2028Bcc: x\u0085y\x00", "=?utf-8?q?no?=", "Caf\u00e9 \U0001f69c " * 20, "long " * 40, "\ud83d half"):
        raw = p.evaluate("v=>feedbackMail(v,'Text')", v) if "\ud83d" not in v else p.evaluate("feedbackMail('\\ud83d half','Text')")
        m = well_made(t, raw.encode("utf-8"))
        want = " ".join(re.sub("[\x00\x85]", "", v.replace("\u2028", "\n")).replace("\ud83d", "\ufffd").split())
        t.same([m["Subject"], len(m.keys()), m.get_content().strip()], [want, 6, "Text"], ascii(v[:20]))


@check
def feedback_other_ways_to_send(t):
    p = t.page()
    p.evaluate("()=>{window.copied='';copyWords=async t=>{window.copied=t;return true};}")
    opened(p)
    p.click("#fbNext")
    t.ok(p.inner_text("#fbText").count("Words: none") == 6, "nothing has to be filled in")
    link = p.get_attribute("#fbLink", "href")
    t.ok(link.startswith("mailto:?subject=Layout%20Planner%20feedback"), "a new email to nobody")
    got = urllib.parse.parse_qs(link.split("?", 1)[1])
    t.same(got["body"][0].replace("\r\n", "\n"), p.evaluate("feedbackText()"), "with the same text")
    t.same(sorted(got), ["body", "subject"], "and nothing else")
    p.click("#fbCopy")
    p.wait_for_function("window.copied")
    t.same(p.evaluate("window.copied===feedbackText()"), True, "the same text to copy")
    p.click("#fbBack")
    p.fill("#fbMore", "&bcc=x " + LONG)
    p.click("#fbNext")
    t.ok(not p.is_visible("#fbLink") and p.is_visible("#fbCopy"), "no link where it would be cut short")
    p.click("#fbBack")
    p.fill("#fbMore", "a&bcc=x")
    p.click("#fbNext")
    t.same(sorted(urllib.parse.parse_qs(p.get_attribute("#fbLink", "href").split("?", 1)[1])), ["body", "subject"], "what is typed can't add to the link")
    src = "".join(f.read_text(encoding="utf-8") for f in (ROOT / "src/js/28o-feedback.js", ROOT / "src/page.html"))
    t.same(re.findall(r"[\w.]+@[\w-]+\.\w+", src), [], "no address in it")
    for wide in (360, 1440):
        p.set_viewport_size({"width": wide, "height": 700})
        t.ok(p.evaluate("(m=>m.scrollWidth<=m.clientWidth)(document.querySelector('#feedModal .mb'))"), f"nothing runs off the side at {wide}")


@check
def feedback_picture_and_project_only_when_ticked(t):
    p = t.page()
    p.evaluate("()=>loadExampleSite()")
    p.wait_for_timeout(400)
    p.evaluate("()=>{state.name='Caf\u00e9\\r\\nBcc: x \u4e2d \"q\"';const was=feedbackFiles;feedbackFiles=async()=>{const f=await was();window.sent=f.map(q=>[...q.bytes]);return f;};}")
    answered(p)
    t.same(p.evaluate("[fbPicture.checked,fbProject.checked]"), [False, False], "off at first")
    t.ok(p.locator(".fbwith label", has_text="names").count() == 2, "both say that names go with them")
    t.ok(not well_made(t, made(p)[1]).is_multipart(), "the words alone")
    before = p.evaluate("contentOf(serializeProject())")
    p.check("#fbPicture")
    p.check("#fbProject")
    t.ok("only goes with the download" in p.inner_text("#fbOther"), "said to go with the download only")
    m = well_made(t, made(p)[1])
    sent = [bytes(b) for b in p.evaluate("sent")]
    t.same(list(m.keys()), ["To", "Subject", "X-Unsent", "MIME-Version", "Content-Type"], "only these headings")
    text, *files = m.iter_parts()
    t.same(text.get_content().replace("\r\n", "\n").rstrip("\n"), p.evaluate("feedbackText()"), "the words come first")
    t.same([(f.get_filename(), f.get_content_type(), f.is_attachment()) for f in files], [("plan.png", "image/png", True), ("project.json", "application/json", True)], "then the two files")
    t.ok([f.get_payload(decode=True) for f in files] == sent, "each comes back byte for byte")
    t.ok(sent[0].startswith(b"\x89PNG") and len(sent[0]) > 20000, "a picture")
    project = json.loads(sent[1].decode("utf-8"))
    t.same(p.evaluate("o=>contentOf(o)===contentOf(serializeProject())&&deserialize(o).types.length===state.types.length", project), True, "this project, and it opens")
    t.same(p.evaluate("contentOf(serializeProject())") == before, True, "and the plan is as it was")
    p.uncheck("#fbPicture")
    t.same([f.get_filename() for f in well_made(t, made(p)[1]).iter_attachments()], ["project.json"], "one without the other")
    p.keyboard.press("Escape")
    opened(p)
    t.same(p.evaluate("[fbPicture.checked,fbProject.checked]"), [False, False], "off again the next time")
    # every byte there is, at lengths that end a line early, late and just right
    for n in (0, 1, 56, 57, 58, 1000):
        raw = p.evaluate("n=>feedbackMail('S','T',[{name:'a.bin',type:'application/octet-stream',bytes:Uint8Array.from({length:n},(_,i)=>i*7)}])", n)
        t.ok(next(well_made(t, raw.encode("utf-8")).iter_attachments()).get_payload(decode=True) == bytes(i * 7 % 256 for i in range(n)), f"{n} bytes")
