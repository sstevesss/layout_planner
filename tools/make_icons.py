"""Writes src/icons.svg, the icons used on the page.   python tools/make_icons.py   then   python build.py

A new icon is one line in OURS. Everything sits on a 48 x 48 square in a cut-paper style: flat shapes with
slightly rounded corners. Colours: a orange, b blue, c green, d pink, e tan, k the colour of the words beside it, w white.
The ones in SHARED come from Monotile Sculptor (same owner); they are kept in tools/shared_icons.svg.
"""
import pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent


def f(d, c):
    return f'<path d="{d}" fill="var(--i-{c})" stroke="var(--i-{c})" stroke-width="3" stroke-linejoin="round"/>'


def s(d, c, w=5):
    return f'<path d="{d}" fill="none" stroke="var(--i-{c})" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'


def o(x, y, r, c):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="var(--i-{c})"/>'


# a piece of walkway, edged as on the floor
def way(d, j):
    return "".join(f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="{j}"/>' for c, w in (("#2f8f4e", 15), ("#a9ecc0", 8.5)))


INK = '<path d="M24 19V28M24 35V35.2" fill="none" stroke="#2b2416" stroke-width="5" stroke-linecap="round"/>'
OURS = {
    "marker": s("M6 41C12 33 16 45 22 39S30 36 33 40", "d", 5) + f("M33 5L43 15L25 33L14 35L16 23Z", "b") + f("M16 24L24 32L14 35Z", "a"),
    "pen": f("M34 5L43 14L19 38L8 41L11 30Z", "b") + f("M11 30L18 37L8 41Z", "a"),
    "highlight": s("M6 42H42", "a", 7) + f("M30 5L42 17L26 31L16 21Z", "b") + f("M16 21L26 31L21 35H11Z", "a"),
    "arrow": s("M8 40L31 17", "d", 6) + f("M41 7L37 25L23 11Z", "d"),
    "box": s("M7 11H41V37H7Z", "d", 6),
    "oval": '<ellipse cx="24" cy="24" rx="18" ry="15" fill="none" stroke="var(--i-d)" stroke-width="6"/>',
    "text": s("M9 15V8H39V15M24 8V40M17 40H31", "d", 5),
    "label": f("M5 13H31L43 24L31 35H5Z", "a") + s("M12 21H26M12 28H22", "w", 4),
    "floor": s("M25 41H7V7H41V41H37", "b", 6) + f("M16 16H25V22H16Z", "a") + f("M29 27H32V32H29Z", "c"),
    "move": s("M24 12V36M12 24H36", "b", 5) + f("M24 4L29 10H19Z", "b") + f("M24 44L29 38H19Z", "b") + f("M4 24L10 19V29Z", "b") + f("M44 24L38 19V29Z", "b"),
    "rotate": s("M35 13A16 16 0 1 0 40 26", "b", 6) + f("M41 5V18H28Z", "b"),
    "pin": f("M17 6H31L29 19L36 27H12L19 19Z", "a") + f("M23 32H25L24 43Z", "e"),
    "angle": s("M41 40H8L34 9", "b", 6) + s("M27 40A19 19 0 0 0 20 26", "a", 5),
    "star": f("M24 4L30 18L45 19L33 29L37 44L24 36L11 44L15 29L3 19L18 18Z", "a"),
    "copy": f("M6 6H30V12H12V30H6Z", "e") + f("M18 18H42V42H18Z", "b"),
    "trash": f("M8 8H18V5H30V8H40V11H8Z", "d") + f("M12 17H36L33 43H15Z", "d"),
    "edit": f("M32 6L42 16L37 21L27 11Z", "a") + f("M23 15L33 25L17 41L6 42L7 31Z", "b"),
    "aside": f("M6 30H14L18 36H30L34 30H42V43H6Z", "e") + s("M24 6V15", "c", 7) + f("M15 17H33L24 27Z", "c"),
    "group": f("M6 6H20V20H6Z", "a") + f("M28 28H42V42H28Z", "b") + s("M29 8H40V19M8 29V40H19", "k", 4),
    "ungroup": f("M6 6H20V20H6Z", "a") + f("M28 28H42V42H28Z", "b") + s("M30 18L40 8M8 40L18 30", "d", 4),
    "camera": f("M5 14H14L18 8H30L34 14H43V40H5Z", "b") + o(24, 26, 9, "w") + o(24, 26, 5, "a"),
    "wall": f("M5 9H27V19H5Z", "b") + f("M30 9H43V19H30Z", "a") + f("M5 22H16V31H5Z", "a") + f("M19 22H43V31H19Z", "b") + f("M5 34H27V43H5Z", "b") + f("M30 34H43V43H30Z", "a"),
    "fence": s("M10 8V42M24 8V42M38 8V42", "a", 5) + s("M4 17H44M4 31H44", "b", 5),
    "detach": s("M4 15H18V6", "b", 7) + s("M44 33H30V42", "a", 7) + s("M20 28L28 20", "d", 4),
    "row": f("M5 14H13V26H5Z M20 14H28V26H20Z M35 14H43V26H35Z", "b") + s("M5 37H43", "a", 5),
    "snap": s("M13 12V25A11 11 0 0 0 35 25V12", "b", 9) + s("M13 8V9", "a", 9) + s("M35 8V9", "a", 9),
    "near": f("M4 16H16V32H4Z", "a") + f("M32 16H44V32H32Z", "b") + s("M21 24H27", "k", 4) + s("M10 7V9H38V7", "c", 4),
    "ruler": f("M5 30L30 5L43 18L18 43Z", "a") + s("M13 25L17 29M20 18L26 24M27 11L31 15", "w", 3),
    "print": f("M13 5H35V13H13Z", "e") + f("M5 19H43V35H38V29H10V35H5Z", "b") + f("M16 35H32V43H16Z", "e"),
    "save": f("M6 6H34L42 14V42H6Z", "b") + f("M16 8H30V15H16Z", "w") + f("M14 27H34V40H14Z", "e"),
    "open": f("M5 9H18L22 14H40V18H5Z", "e") + f("M5 24H43L39 41H8Z", "a"),
    "mail": f("M5 10H43V39H5Z", "b") + s("M7 13L24 27L41 13", "w", 4),
    "image": f("M5 8H43V40H5Z", "e") + o(16, 18, 4.5, "a") + f("M10 36L20 25L27 31L32 27L39 36Z", "b"),
    "bolt": f("M27 4L9 27H21L19 44L39 19H26Z", "a"),
    "warn": f("M24 7L43 41H5Z", "a") + INK,
    "check": s("M9 25L19 35L39 13", "c", 7),
    "library": f("M6 6H20V20H6Z", "a") + f("M28 6H42V20H28Z", "b") + f("M6 28H20V42H6Z", "c") + f("M28 28H42V42H28Z", "d"),
    "shape": f("M7 7H25V21H41V41H7Z", "b") + s("M37 5V15M32 10H42", "c", 5),
    "door": s("M4 40H13M35 40H44", "k", 6) + s("M15 38V10", "a", 6) + s("M15 10A28 28 0 0 1 35 36", "b", 3.5),
    "gate": s("M4 24H12M36 24H44", "b", 5) + s("M12 14V34M36 14V34", "a", 6) + s("M14 32L30 42", "k", 4),
    "waysharp": way("M14 45V14H45", "miter"),
    "waybend": way("M14 45V34A20 20 0 0 1 34 14H45", "round"),
    "route": s("M17 37H30A6.5 6.5 0 0 0 30 24H18A6.5 6.5 0 0 1 18 11H30", "b", 4.5) + o(10, 37, 6, "a") + o(38, 11, 6, "c"),
    "learn": f("M24 8L44 18L24 28L4 18Z", "b") + f("M13 28L24 33.5L35 28V36L24 41L13 36Z", "a"),
    "area": f("M24 5C33 5 39 11 39 19C39 29 24 43 24 43S9 29 9 19C9 11 15 5 24 5Z", "d") + o(24, 19, 6, "w"),
    "caret": s("M14 19L24 29L34 19", "k"),
    "left": s("M29 11L16 24L29 37", "k"),
    "right": s("M19 11L32 24L19 37", "k"),
    "up": s("M11 30L24 17L37 30", "k"),
    "wallside": f("M6 5H12V43H6Z", "k") + f("M20 13H41V35H20Z", "b"),
    "person": o(24, 13, 8, "a") + f("M11 42C11 31 16 27 24 27S37 31 37 42Z", "a"),
    "body": f("M8 12H40V36H8Z", "b"),
    "zone": f("M11 13H37V35H11Z", "a") + s("M6 14V8H12M22 8H26M36 8H42V14M42 22V26M42 34V40H36M26 40H22M12 40H6V34M6 26V22", "k", 4),
    "ground": f("M5 9H43V39H5Z", "a") + f("M12 39L20 9H28L36 39Z", "b") + s("M24 14V18M24 24V28M24 33V37", "w", 3),
    "down": s("M11 18L24 31L37 18", "k"),
    "walkway": f("M15 4H33V44H15Z", "c") + s("M24 9V15M24 21V27M24 33V39", "w", 4),
    "safety": f("M24 5L41 11V23C41 33 34 40 24 44C14 40 7 33 7 23V11Z", "c") + s("M24 15V26M24 34V34.2", "w", 5),
    "loop": s("M38 14V20A8 8 0 0 1 30 28H14", "k", 5) + f("M15 20V36L6 28Z", "k"),
}
SHARED = "undo redo plus minus fit x eye eyeoff sun moon help export designs new more brush erase info select".split()

if __name__ == "__main__":
    shared = (ROOT / "tools" / "shared_icons.svg").read_text(encoding="utf-8")
    out = []
    for name in SHARED:
        symbol = re.search(rf'<symbol id="i-{name}" .*?</symbol>', shared, re.S).group(0)
        # inside a mask the icon colours are not set, so a hole drawn in them does not cut: draw holes in black
        symbol = re.sub(r"<mask .*?</mask>", lambda m: re.sub(r"var\(--i-\w\)", "#000", m.group(0)), symbol, flags=re.S)
        out.append(symbol)
    assert not set(OURS) & set(SHARED)
    out += [f'<symbol id="i-{n}" viewBox="0 0 48 48">{d}</symbol>' for n, d in OURS.items()]
    (ROOT / "src" / "icons.svg").write_bytes(("\n".join(out) + "\n").encode("utf-8"))
    print(len(out), "icons written")
