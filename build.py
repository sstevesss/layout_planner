"""Builds index.html, the whole planner in one offline file, from the pieces in src/.

    python build.py

src/page.html  the page: panels, buttons, windows
src/style.css  how it looks
src/icons.svg  the icons (made by tools/make_icons.py)
src/js/*.js    the code, joined in file-name order into one <script>

All the code shares one script on purpose (pieces use each other's names directly), so there are no
modules and nothing to install. Always edit src/, never index.html.
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
CSS_MARK = "/* build.py puts src/style.css here */\n"
ICON_MARK = "<!-- build.py puts src/icons.svg here -->\n"
JS_MARK = "// build.py puts src/js here\n"


def read(path):
    return path.read_bytes().decode("utf-8").replace("\r\n", "\n")


def build():
    """The finished page as text."""
    page = read(ROOT / "src" / "page.html")
    for mark in (CSS_MARK, ICON_MARK, JS_MARK):
        assert page.count(mark) == 1, f"src/page.html must contain this once: {mark.strip()}"
    code = "".join(read(p).rstrip("\n") + "\n" for p in sorted((ROOT / "src" / "js").glob("*.js")))
    assert "</script" not in code.lower(), "the code must not contain a closing script tag"
    page = page.replace(CSS_MARK, read(ROOT / "src" / "style.css")).replace(ICON_MARK, read(ROOT / "src" / "icons.svg"))
    return page.replace(JS_MARK, code)


if __name__ == "__main__":
    html = build()
    (ROOT / "index.html").write_bytes(html.encode("utf-8"))
    print(f"index.html built: {len(html):,} characters")
