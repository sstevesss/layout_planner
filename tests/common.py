"""Shared bits for the checks: a browser, a small web server, and one way to talk to both pages."""
import os
import contextlib, functools, http.server, pathlib, sys, threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

# v8.1 used other names for a few functions. The checks use the new names on both pages.
OLD_NAMES = """
const openSide=n=>goStep(n),toStep=openSide;const checkLayout=auditV8,cellsOf=v8cells,nameOf=v8name,nudge=v81Nudge,duplicateSelected=v8Duplicate,selectedItems=v8Selected;
const groupSelected=v8Group,deleteItem=v8DeleteInstance;const pick=ids=>{v8Selection=new Set(ids);ui.selected=ids[ids.length-1]||null;};
"""
# openSide and toStep: the panel of a part of the work. On the old screen that part is a step
NEW_NAMES = "window.toStep=n=>openSide(trafficView()?'t'+n:n);if(window.OLD_SCREEN){const side=openSide;openSide=(k,f)=>{if(ns.on)return side(k,f);const n=+String(k).replace('t','');if(String(k)[0]==='t'||(n===1&&trafficView()))goTraffic(n);else goStep(n);};}"
NEW_NAMES += "const pick=ids=>{selection=new Set(ids);ui.selected=ids[ids.length-1]||null;};\n"

# the same "random" numbers every time, so two runs can be compared
SEED = """
(()=>{let s=1;const next=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
Math.random=next;window.reseed=n=>{s=n;};})();
"""


# A search in the background can end before a check gets to its Cancel button. This keeps back what is sent to the
# searches that `which` (a function of the message, in JavaScript) picks, so they stay running until let go. A search
# that has been stopped is marked, and never gets what was kept back for it
HOLD_SEARCHES = """which=>{const W=window.realWorker||(window.realWorker=window.Worker),held=window.heldSearches=[],pick=eval(which);
  window.Worker=class extends W{postMessage(m){if(pick(m))held.push({w:this,m});else super.postMessage(m);}terminate(){this.stopped=true;super.terminate();}send(m){super.postMessage(m);}};}"""
# how many are being kept back, and how many of those have not been stopped
HELD_SEARCHES = "()=>[heldSearches.length,heldSearches.filter(h=>!h.w.stopped).length]"
# let them go, and have no more kept back
LET_SEARCHES_GO = "()=>{window.Worker=window.realWorker;heldSearches.forEach(h=>{if(!h.w.stopped)h.w.send(h.m);});}"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@contextlib.contextmanager
def server():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{s.server_address[1]}"
    finally:
        s.shutdown()


def open_page(browser, base, path="index.html", width=1440, height=850, old=None, **kw):
    """A fresh page with its own empty storage. `page.errors` collects anything that goes wrong in it."""
    ctx = browser.new_context(viewport={"width": width, "height": height}, **kw)
    page = ctx.new_page()
    page.set_default_timeout(5000)
    page.set_default_navigation_timeout(20000)   # loading only: slow on a busy computer
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.add_init_script(SEED)
    # the few checks in still_old.txt start on the screen before this one, until they are moved over (PLAN.md, "The old screen goes")
    if old if old is not None else os.environ.get("OLD_SCREEN"):
        ctx.add_init_script("window.OLD_SCREEN=true")
    # WIDE_FONT=Verdana: other computers' lettering is wider than Windows' (GitHub's own run has such a one). Run the checks so before a push
    wide = os.environ.get("WIDE_FONT")
    if wide:
        def swap(route):
            got = route.fetch()
            route.fulfill(response=got, body=got.text().replace("system-ui", wide))
        page.route("**/index.html", swap)
    page.goto(f"{base}/{path}")
    page.add_script_tag(content=OLD_NAMES if "v8.1" in path else NEW_NAMES)
    # the welcome window opens a moment after loading (later on a slow machine): wait for it, then close it
    page.wait_for_function("!document.querySelector('#welcomeModal').classList.contains('hidden')")
    page.evaluate("closeModals()")
    return page
