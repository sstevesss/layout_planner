"""Checks on how the page looks and handles.   python tests/screens.py          everything
                                            python tests/screens.py contrast   only checks with that word in their name

Nothing over the floor or the main buttons, no sideways scrolling, every control named, text easy to
read in both looks, no emoji, and everything usable from the keyboard.
"""
import sys, time

SIZES = [(1440, 850), (1280, 720), (1024, 768), (768, 1024), (390, 844)]
CHECKS = []


def check(fn):
    CHECKS.append(fn)
    return fn


LOAD = "async()=>{reseed(7);state.types=[];state.instances=[];await loadExample('workshop');}"
RESET = """()=>{closeModals();closeMenus();document.querySelector('#scorePop').classList.add('hidden');
  document.querySelector('#toast').classList.remove('show');if(ui.preview)exitPreview();if(ui.placing)stopPlacing();
  setMode('arrange');pick([]);updateSelTools();render();window.scrollTo(0,0);}"""
SELECT = "n=>{goStep(3);pick(state.instances.filter(i=>i.placed&&typeById(i.typeId).layer!=='building').slice(0,n).map(i=>i.id));updateSelTools();render();}"
CLASH = """()=>{goStep(3);const a=state.instances.filter(i=>i.placed&&typeById(i.typeId).layer!=='building');
  a[1].x=a[0].x;a[1].y=a[0].y;refreshAll();pick([a[1].id]);updateSelTools();render();}"""

# the states of the main page
SCREENS = [(f"step {n}", f"()=>goStep({n})") for n in range(1, 7)] + [
    ("one selected", f"()=>({SELECT})(1)"),
    ("several selected", f"()=>({SELECT})(3)"),
    ("painting", "()=>{goStep(1);setMode('paint');}"),
]
# pop-ups and windows: (name, how to open it, what to look inside)
POPUPS = [
    ("Menu", "()=>document.querySelector('header .menu>button').click()", "header .dd"),
    ("View", "()=>document.querySelector('footer .menu>button').click()", "footer .dd"),
    ("Figures", "()=>document.querySelector('#btnScore').click()", "#scorePop"),
]
WINDOWS = [
    ("welcome", "()=>openModal('#welcomeModal')", "#welcomeModal"),
    ("library", "()=>openLibrary()", "#libModal"),
    ("new floor", "()=>document.querySelector('#btnNewArea').click()", "#areaModal"),
    ("object editor", "()=>{editorInstance=null;openEditor(state.types[0]);}", "#objModal"),
    ("help", "()=>openModal('#helpModal')", "#helpModal"),
    ("lessons", "()=>lessonChooser()", "#lessonModal"),
    ("projects", "()=>openProjects()", "#projModal"),
    ("share", "()=>openExport()", "#expModal"),
    ("layout check", "()=>openReview()", "#reviewModal"),
    ("name and notes", "()=>openDetails(state.instances[0].id)", "#metaModal"),
    ("simple box", "()=>openQuickAdd()", "#quickModal"),
    ("confirm", "()=>{deleteType(state.types[0].id);}", "#dlgModal"),
]


def workshop(t, width=1440, height=850, look="light"):
    p = t.page(width=width, height=height, color_scheme=look, reduced_motion="reduce", has_touch=width < 800)
    p.evaluate(LOAD)
    return p


def show(p, code):
    p.evaluate(RESET)
    p.evaluate(code)
    p.wait_for_timeout(60)


def option(p):
    """Look at the first optimiser option (searching once)."""
    p.evaluate(RESET)
    p.evaluate("goStep(5)")
    if not p.evaluate("!!ui.results"):
        p.evaluate("()=>{document.querySelector('#effort').value='quick';startOptimise();}")
        p.wait_for_function("ui.results&&!ui.worker", timeout=60000)
    p.evaluate("previewResult(0)")
    p.wait_for_timeout(100)


# ---------- nothing on top of the floor or the main buttons ----------
COVERED = """()=>{
  const bad=[],name=e=>e?(e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+[...e.classList].join('.')):'nothing';
  const buttons=['#btnUndo','#btnRedo','#btnHelp','header .menu>button','#btnExportImg','#steps .step.on','#warnBtn','#btnScore',
    '#modeSeg button','#selTools button','footer .menu>button','#zoomOut','#zoomIn','#zoomFit','#navNext','#navBack','#pvApply','#pvExit'];
  for(const sel of buttons)for(const el of document.querySelectorAll(sel)){
    if(!el.getClientRects().length)continue;
    el.scrollIntoView({block:'center',inline:'nearest'});
    const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,top=document.elementFromPoint(x,y);
    if(r.left<-1||r.right>innerWidth+1||!(top===el||el.contains(top)))bad.push(sel+' '+(el.dataset.a||el.dataset.mode||'')+' is under '+name(top));
  }
  const wrap=document.querySelector('#canvasWrap');wrap.scrollIntoView({block:'center'});
  const w=wrap.getBoundingClientRect();
  for(let i=1;i<8;i++)for(let j=1;j<8;j++){
    const x=w.left+w.width*i/8,y=w.top+w.height*j/8,top=document.elementFromPoint(x,y);
    if(top!==wrap&&top!==document.querySelector('#grid'))bad.push('floor at '+i+'/8,'+j+'/8 is under '+name(top));
  }
  window.scrollTo(0,0);
  return [...new Set(bad)].slice(0,6);
}"""


@check
def screens_nothing_covers_the_floor_or_buttons(t):
    for w, h in SIZES:
        p = workshop(t, w, h)
        for name, code in SCREENS:
            show(p, code)
            t.same(p.evaluate(COVERED), [], f"{w}x{h} {name}")
        option(p)
        t.same(p.evaluate(COVERED), [], f"{w}x{h} looking at an option")
        show(p, CLASH)
        t.same(p.evaluate(COVERED), [], f"{w}x{h} things to fix")
        if w > 760:   # on a phone the message goes to the bottom of the screen instead
            show(p, "()=>{goStep(3);toast('Pinned: the optimiser won’t move it');}")
            t.same(p.evaluate(COVERED), [], f"{w}x{h} with a message showing")
            over = p.evaluate("""()=>{const a=document.querySelector('#toast').getBoundingClientRect(),b=document.querySelector('#canvasWrap').getBoundingClientRect();
              return Math.max(0,Math.round(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)));}""")
            t.same(over, 0, f"{w}x{h}: pixels of a short message over the floor")


# ---------- no sideways scrolling, nothing cut off ----------
SIDEWAYS = """root=>{
  const bad=[],W=innerWidth,name=e=>e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+[...e.classList].join('.')+' "'+e.textContent.trim().slice(0,20)+'"';
  if(document.documentElement.scrollWidth>W)bad.push('the page is '+document.documentElement.scrollWidth+' wide');
  const scrolls=e=>{for(let a=e.parentElement;a&&a!==document.body;a=a.parentElement){const o=getComputedStyle(a).overflowX;if(o==='auto'||o==='hidden'||o==='scroll')return true;}return false;};
  for(const e of document.querySelectorAll(root+' *')){
    const r=e.getBoundingClientRect(),s=getComputedStyle(e);
    if(!r.width||s.visibility==='hidden')continue;
    if((r.right>W+1||r.left<-1)&&!scrolls(e))bad.push(name(e)+' is off the side');
    if(e.matches('.pbody,.mb,.dd,#toolbar,#previewBanner,#scorePop,#steps,.lib')&&e.scrollWidth>e.clientWidth+1)bad.push(name(e)+' scrolls sideways');
    if(e.matches('#snapList input,#jobs input[data-a=name]')&&e.scrollWidth>e.clientWidth+1)bad.push(name(e)+' is cut off: '+e.value);
  }
  return [...new Set(bad)].slice(0,6);
}"""


@check
def screens_no_sideways_scrolling(t):
    for w, h in (SIZES[0], SIZES[2], SIZES[3], SIZES[4]):
        p = workshop(t, w, h)
        for name, code in SCREENS:
            show(p, code)
            t.same(p.evaluate(SIDEWAYS, "body"), [], f"{w}x{h} {name}")
        for name, code, root in POPUPS + WINDOWS:
            show(p, code)
            t.same(p.evaluate(SIDEWAYS, root), [], f"{w}x{h} {name}")


@check
def screens_steps_fit_with_wider_lettering(t):
    # other computers do not have this one's lettering. Verdana is about as wide as any (Linux uses one like it)
    for w, h in ((1920, 1000), (1440, 850), (1366, 768), (1200, 800), (1024, 768), (768, 1024)):
        p = workshop(t, w, h)
        p.add_style_tag(content="*{font-family:Verdana,'DejaVu Sans',sans-serif!important}")
        p.evaluate("()=>window.dispatchEvent(new Event('resize'))")
        for step in (1, 3, 6):
            p.evaluate("n=>goStep(n)", step)
            t.same(p.evaluate("()=>{const s=$('#steps');return s.scrollWidth-s.clientWidth;}") <= 1, True, f"{w} wide, step {step}: all the steps can be seen")
        t.ok(p.evaluate("()=>document.documentElement.scrollWidth<=innerWidth"), f"{w} wide: nothing off the side")
    # the top bar keeps its height from step to step, or the floor would jump
    p = workshop(t, 1500, 850)
    p.add_style_tag(content="*{font-family:Verdana,'DejaVu Sans',sans-serif!important}")
    seen = 0
    for w in range(1330, 1561, 10):
        p.set_viewport_size({"width": w, "height": 850})
        heights = p.evaluate("()=>[1,2,3,4,5,6].map(n=>{goStep(n);return document.querySelector('header').offsetHeight;})")
        seen += len(set(heights)) == 1
    t.same(seen, 24, "the same height at every step, at 24 widths")


# ---------- every control has a name, and a tooltip if it is only an icon ----------
NAMES = """()=>{
  const bad=[],text=e=>(e?.textContent||'').trim();
  for(const e of document.querySelectorAll('button,input:not([type=hidden]),select,textarea,summary,a[href],[tabindex]:not([tabindex="-1"])')){
    const by=e.getAttribute('aria-labelledby');
    const label=e.getAttribute('aria-label')||(by&&text(document.getElementById(by)))||[...(e.labels||[])].map(text).join(' ').trim();
    const own=e.matches('input,select,textarea')?'':text(e);
    const where=(e.id?'#'+e.id:e.outerHTML.slice(0,90));
    if(!(label||own||e.title||e.placeholder))bad.push('no name: '+where);
    if(e.matches('button,summary')&&!/\\p{L}{2}/u.test(own)&&!e.title)bad.push('icon or symbol without a tooltip: '+where);
  }
  return bad.slice(0,8);
}"""


@check
def screens_controls_have_names(t):
    for width, height in ((1440, 850), (390, 844)):
        p = workshop(t, width, height)
        p.evaluate("()=>{goStep(1);addZone();addRule();saveSnapshot('A layout',false);}")
        for name, code in SCREENS:
            show(p, code)
            t.same(p.evaluate(NAMES), [], f"{width} wide, {name}")
        for name, code, _ in WINDOWS:
            show(p, code)
            t.same(p.evaluate(NAMES), [], f"{width} wide, {name}")


# ---------- text contrast of at least 4.5 to 1 ----------
CONTRAST = """root=>{
  const c=document.createElement('canvas');c.width=c.height=1;const g=c.getContext('2d',{willReadFrequently:true});
  const rgba=col=>{g.clearRect(0,0,1,1);g.fillStyle='#000';g.fillStyle=col;g.fillRect(0,0,1,1);const d=g.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255];};
  const over=(top,under)=>[0,1,2].map(i=>top[i]*top[3]+under[i]*(1-top[3])).concat(1);
  const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
  const background=e=>{const stack=[];for(let a=e;a;a=a.parentElement){const k=rgba(getComputedStyle(a).backgroundColor);if(k[3]>0)stack.push(k);if(k[3]>=1)break;}
    let out=rgba(getComputedStyle(document.body).backgroundColor);for(let i=stack.length-1;i>=0;i--)out=over(stack[i],out);return out;};
  const bad=[];let seen=0;
  for(const top of document.querySelectorAll(root))for(const e of [top,...top.querySelectorAll('*')]){
    if(e.closest('svg,canvas,option,:disabled,.hidden'))continue;
    const field=e.matches('input:not([type=checkbox]):not([type=color]):not([type=range]):not([type=file]),select,textarea');
    const words=field?(e.matches('select')?e.options[e.selectedIndex]?.text:e.value||e.placeholder):[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();
    if(!words||!e.getClientRects().length)continue;
    const s=getComputedStyle(e);if(s.visibility==='hidden')continue;
    let alpha=1;for(let a=e;a;a=a.parentElement)alpha*=+getComputedStyle(a).opacity;
    if(alpha===0)continue;
    const bg=background(e),ink=rgba(field&&!e.value&&e.placeholder?getComputedStyle(e,'::placeholder').color:s.color);
    ink[3]*=alpha;const fg=over(ink,bg),a=lum(fg),b=lum(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    seen++;
    if(ratio<4.5)bad.push(ratio.toFixed(2)+' "'+String(words).slice(0,30)+'" '+(e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+[...e.classList].join('.')));
  }
  return {seen,bad:[...new Set(bad)].slice(0,12)};
}"""


@check
def screens_contrast(t):
    for look in ("light", "dark"):
        p = workshop(t, look=look)
        total = 0

        def measure(name, root):
            nonlocal total
            got = p.evaluate(CONTRAST, root)
            total += got["seen"]
            t.same(got["bad"], [], f"{look}: {name}")

        p.evaluate("()=>{goStep(1);addZone();addRule();saveSnapshot('A layout',false);}")
        p.evaluate("()=>{setUiMode('advanced');}")
        for name, code in SCREENS:
            show(p, code)
            measure(name, "header,main,#toast")
        option(p)
        measure("looking at an option", "header,main")
        show(p, CLASH)
        measure("things to fix", "header,main")
        for name, code, root in POPUPS:
            show(p, code)
            measure(name, root)
        for name, code, root in WINDOWS:
            show(p, code)
            measure(name, root)
        show(p, "()=>toast('A message')")
        measure("message", "#toast")
        t.ok(total > 600, f"{look}: {total} pieces of text measured")


# ---------- no emoji ----------
@check
def screens_no_emoji(t):
    p = workshop(t)
    for name, code, _ in [("page", "()=>goStep(4)", "")] + WINDOWS:
        show(p, code)
        t.same(p.evaluate(r"""()=>{const b=document.body.cloneNode(true);b.querySelectorAll('script,style').forEach(e=>e.remove());
          const words=b.textContent+[...document.querySelectorAll('[title],[placeholder],[aria-label]')].map(e=>e.title+e.placeholder+e.getAttribute('aria-label')).join(' ');
          return [...new Set(words.match(/\p{Extended_Pictographic}/gu)||[])];}"""), [], f"emoji with {name} open")


# ---------- keyboard ----------
FOCUS = """()=>{const e=document.activeElement;if(!e||e===document.body)return null;const s=getComputedStyle(e);
  e.dataset.tabbed=1;return {id:e.id,ring:s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0};}"""


@check
def screens_keyboard(t):
    p = workshop(t)
    show(p, f"()=>({SELECT})(1)")
    p.evaluate("document.activeElement.blur()")
    order, plain = [], []
    for _ in range(160):
        p.keyboard.press("Tab")
        got = p.evaluate(FOCUS)
        if not got:
            continue
        order.append(got["id"])
        if not got["ring"]:
            plain.append(got["id"])
    t.same(sorted(set(plain)), [], "controls with no focus ring")
    missed = p.evaluate("""()=>[...document.querySelectorAll('header button,header input,main button,main input,main select')]
      .filter(e=>!e.disabled&&e.type!=='file'&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&!e.dataset.tabbed&&!e.closest('.dd,.chip,#scorePop'))
      .map(e=>e.id||e.outerHTML.slice(0,80)).slice(0,6)""")
    t.same(missed, [], "controls Tab never reaches")
    first = [order.index(x) for x in ("projName", "btnUndo", "btnExportImg", "btnLib", "warnBtn", "zoomFit") if x in order]
    t.ok(len(first) == 6 and first == sorted(first), f"Tab goes header, panel, figures, floor row: {first}")

    # pop-ups: Escape shuts them and goes back to the button, even from a tick box inside
    for button, inside, popup in (("header .menu>button", "#btnImport", ".menu.open"), ("footer .menu>button", "#optGrid", ".menu.open"),
                                  ("#btnScore", "#scorePop", "#scorePop:not(.hidden)"), ("#warnBtn", "#scorePop", "#scorePop:not(.hidden)")):
        p.evaluate(RESET)
        p.focus(button)
        p.keyboard.press("Enter")
        if inside != "#scorePop":
            p.focus(inside)
        p.keyboard.press("Escape")
        t.ok(p.evaluate("([b,o])=>!document.querySelector(o)&&document.activeElement===document.querySelector(b)", [button, popup]),
             f"Escape shuts the pop-up from {button} and returns there")

    # windows: Tab stays inside, Escape shuts and returns focus
    p.evaluate("goStep(2)")
    for button, window in (("#btnLib", "#libModal"), ("#btnNewObj", "#objModal"), ("#simple", "#quickModal"), ("#btnHelp", "#helpModal"),
                           ("#btnExportImg", "#expModal"), ('#bank [data-a="del"]', "#dlgModal")):
        p.evaluate(RESET)
        p.focus(button)
        p.keyboard.press("Enter")
        p.wait_for_timeout(80)
        out = 0
        for key in ["Tab"] * 45 + ["Shift+Tab"] * 8:
            p.keyboard.press(key)
            out += not p.evaluate("w=>!!document.activeElement.closest(w)", window)
        t.same(out, 0, f"{window}: times Tab left the window")
        p.keyboard.press("Escape")
        t.ok(p.evaluate("([b,w])=>document.querySelector(w).classList.contains('hidden')&&document.activeElement===document.querySelector(b)", [button, window]),
             f"{window}: Escape shuts it and returns to {button}")

    # from a menu item, focus comes back to the menu button
    p.evaluate(RESET)
    p.focus("header .menu>button")
    p.keyboard.press("Enter")
    p.focus("#btnNewArea")
    p.keyboard.press("Enter")
    p.keyboard.press("Escape")
    t.ok(p.evaluate("document.activeElement===document.querySelector('header .menu>button')"), "after a window opened from the Menu, focus returns to Menu")

    # Enter on Cancel cancels
    p.evaluate(RESET)
    types = p.evaluate("state.types.length")
    p.click('#bank [data-a="del"]')
    p.focus("#dlgCancel")
    p.keyboard.press("Enter")
    t.same(p.evaluate("state.types.length"), types, "Enter on Cancel deletes nothing")


if __name__ == "__main__":
    from playwright.sync_api import sync_playwright
    from check import Tester
    from common import server

    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    word = "_".join(sys.argv[1:]).lower()
    good = bad = 0
    start = time.time()
    with server() as base, sync_playwright() as pw:   # one browser, one check after another
        browser = pw.chromium.launch()
        for fn in [f for f in CHECKS if word in f.__name__]:
            t, t0 = Tester(browser, base), time.time()
            try:
                fn(t)
            except Exception as e:
                t.ok(False, "stopped: " + str(e)[:600])
            for p in t.pages:
                t.ok(not p.errors, f"no errors in the page: {p.errors[:2]}")
                p.context.close()
            good, bad = good + t.good, bad + len(t.bad)
            print(f"{'FAIL' if t.bad else 'ok  '} {fn.__name__.replace('_', ' ')}  ({t.good} checks, {time.time() - t0:.1f}s)")
            for what in t.bad:
                print("     -", what)
        browser.close()
    print(f"\n{good} checks pass" + (f", {bad} FAIL" if bad else "") + f" ({time.time() - start:.0f}s)")
    sys.exit(1 if bad else 0)
