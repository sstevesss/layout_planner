# Layout Planner: working notes

Offline single-page tool (plain JavaScript, no dependencies) for arranging a workshop floor. The users are workshop staff. `PLAN.md` is the plan.

The purpose is organising and planning operations. Safety is an add-on (`SAFETY_CHECKS` in `25c-zone-rules.js`, the strip in `25d-safety.js`): always in view, one suggestion at a time, one click to deal with, never in the main list. `HARD_RULES` are the exception.

## Commands

```
python build.py              # src/ -> index.html
python tests/check.py        # checks; add a word to run only matching ones
                             # lessons.py, using.py and screens.py are part of it
python tools/make_icons.py   # -> src/icons.svg, then build
```

The optimiser's results on the examples are held to `tests/optimiser_results.json`. After a change meant to alter them, run `same_as_v81_examples` once with `STORE_RESULTS=1`, and say so in the commit.

Needs Python Playwright with Chromium. Build and commit `index.html` with every change to `src/`.

## How the code fits together

- `src/page.html`, `src/style.css`, `src/icons.svg`, `src/js/NN-name.js`.
- All of `src/js` is joined in file-name order into one `<script>` with **one shared scope**. No modules. Names are used across files directly. A top-level `const` or `let` must be defined before code that runs at load uses it; `99-start.js` starts the app and stays last.
- **Never edit `index.html`** (it is built) or **`reference/v8.1.html`** (the owner's original; the checks compare against it).
- Icons come from `tools/make_icons.py` (some are copied from `tools/shared_icons.svg`). Do not edit `src/icons.svg` by hand.

## One plan, many views

Going into a building or bay changes the view, never what is true. Before building any feature, go through the questions in `PLAN.md`, "One plan, many views": does it reach past an edge, move through it, measure, count, change or print more than is on the screen? A bay or room is a view of its floor, not a floor of its own. Only a building's storeys are separate floors (`state` is the open one), so anything that can cross a wall goes through `20b-whole-site.js`.

## Do not change

People have saved work that depends on these:

- Saved-file keys `o.v8` and each saved layout's `v8meta`. The file's `app` value (`APP_ID`) must also stay, or old files are refused.
- localStorage `5s-layout-projects` (list of projects), `5s-layout-project-<id>` (one project each: `{rev, changed, data}`) and `5s-look` (light or dark), `layout-planner-view-v1` (the View switches). sessionStorage `5s-layout-open-project` (the one this tab has open).
- localStorage `5s-layout-planner-autosave-v1`: the single save of earlier versions. It is copied into a project once. Never delete it.

## Design rules

- Colours and shadows are CSS variables at the top of `src/style.css`, with light and dark values. Use them; do not hard-code interface colours.
- Nothing covers the floor.
- Blue (`--on`) is for the main action or what is in use. Amber (`--warn`) is for what needs attention.
- No emoji. Plain words. Every control has a name (visible text, `aria-label` or a label).

## Before pushing

**Do not push until the owner has tried it and said yes.** The repo is public: no personal details, employer names or email addresses in files.
