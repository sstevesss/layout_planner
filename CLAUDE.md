# Layout Planner: working notes

Offline single-page tool (plain JavaScript, no dependencies) for arranging a workshop floor. The users are workshop staff. `PLAN.md` is the plan.

The main aim is laying out workshops, yards and sites by hand with no friction, for people who are not confident with software. Dragging comes first; a shortcut is an extra, never the only way. The optimiser is secondary and labelled experimental.

Safety is an add-on (`SAFETY_CHECKS` in `25c-zone-rules.js`, the strip in `25d-safety.js`): always in view, one suggestion at a time, one click to deal with, never in the main list. `HARD_RULES` are the exception.

## Commands

```
python build.py              # src/ -> index.html
python tests/check.py saved  # only the checks with that word in their function name (not the file name)
python tests/check.py        # all of them, about 10 minutes; "part 1/2" and "part 2/2" side by side are quicker
python tools/make_icons.py   # -> src/icons.svg, then build
```

The optimiser's results on the examples are held to `tests/optimiser_results.json`. After a change meant to alter them, run `same_as_v81_examples` once with `STORE_RESULTS=1`, and say so in the commit.

While working, run the checks near the change. Run all of them before a push. Do not edit `src/`, `tests/` or `index.html` during a full run: the checks read them as they go.

Needs Python Playwright with Chromium. Build and commit `index.html` with every change to `src/`.

When the owner corrects the same thing twice, or the same fault comes back, add a check for it in `tests/` (as `tests/exact.py` does for direct moves) instead of another note. Write a rule here only when a check cannot tell.

## How the code fits together

**New here? Read `docs/app-model.md` first**: what the app is made of, the names in the code, and where to change what. `docs/features.json` ties every feature to its button, function, file and checks. Keep both true when you add, move or remove something; `tests/model.py` finds names that are gone, not features that are missing.

- All of `src/js` is joined in file-name order into one `<script>` with **one shared scope**. No modules. Names are used across files directly. A top-level `const` or `let` must be defined before code that runs at load uses it; `99-start.js` starts the app and stays last.
- Do not edit `index.html` (it is built) or `reference/v8.1.html` (the owner's original; the checks compare against it).
- Icons come from `tools/make_icons.py` (some are copied from `tools/shared_icons.svg`). Do not edit `src/icons.svg` by hand.

## Easy to get wrong

- Things, walls and bays stand at any position and angle, with true sizes in metres. Buildings turn to any angle but move by whole squares of the site. The painted squares are older and only approximate them. Build nothing new on squares.
- Move or turn a thing only through `putAt` and the helpers built on it (`putPlace`, `placeAtAngle`). `tests/exact.py` finds direct writes; an exception is listed there with its reason.
- `state` is null while a project is being opened, so nothing `deserialize` calls may use it.
- When a saved file holds something older versions would get wrong, raise `UNDERSTANDS` in `02-basics.js` and give the file that number in `needs`, so they refuse it plainly.
- Timed searches (`search_full_garage`, `search_newcomers_garage`) and page timeouts sometimes fail on a busy computer. Run one again by itself before believing or dismissing it.
- Lettering on GitHub's machines is wider than on Windows. Text that only just fits here fails there.
- Some files have Windows line endings. Keep each file's own.

## One plan, many views

Going into a building or bay changes the view, never what is true. Before building any feature, go through the questions in `PLAN.md`, "One plan, many views": does it reach past an edge, move through it, measure, count, change or print more than is on the screen? A bay or room is a view of its floor, not a floor of its own. Only a building's storeys are separate floors (`state` is the open one), so anything that can cross a wall goes through `20b-whole-site.js`.

## Do not change

People have saved work that depends on these:

- Saved-file keys `o.v8` and each saved layout's `v8meta`. The file's `app` value (`APP_ID`) must also stay, or old files are refused.
- localStorage `5s-layout-projects` (list of projects), `5s-layout-project-<id>` (one project each: `{rev, changed, data}`) and `5s-look` (light or dark), `layout-planner-view-v1` (the View switches), `5s-layout-favourites` (sets and bays to use again). sessionStorage `5s-layout-open-project` (the one this tab has open).
- localStorage `5s-layout-planner-autosave-v1`: the single save of earlier versions. It is copied into a project once. Never delete it.

## Design rules

**Read `DESIGN.md` before adding or changing anything a person sees**, and give it to any agent that designs, builds or reviews the interface (not to one asked for fresh eyes). The ones broken most easily:

- Colours and shadows are CSS variables at the top of `src/style.css`, with light and dark values. Use them; do not hard-code interface colours.
- Nothing covers the floor, except the small bar beside what is chosen (four buttons at most).
- Warn, do not block. Buildings and zones move only in Edit site, so nobody shifts one by accident.
- Blue (`--on`) is for the main action or what is in use. Amber (`--warn`) is for what needs attention.
- No emoji. Plain words. Every control has a name (visible text, `aria-label` or a label).

## Before pushing

Do not push until the owner has tried it and said yes. A push goes straight to the live page that people use. The repo is public: no personal details, employer or business names, or email addresses in files. After a push, see that GitHub's checks passed.

Anything raised but not built goes in `PLAN.md`.
