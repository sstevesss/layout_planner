# Layout Planner

Arrange a workshop floor on screen before moving anything heavy. You draw the floor, add benches, racking, bins and doors, say what people walk between, and it suggests layouts with less walking or more open floor.

## Open it

Download `index.html` and open it in a web browser. There is nothing to install, it works without a network, and nothing you type or load is uploaded.

## The six steps

1. **Floor**: type the size of the area, or trace a picture of a plan. Paint walls, keep-clear spots and walkways.
2. **Objects**: add what lives there, from the library, as a simple box, or draw your own shape.
3. **Current layout**: put things where they are today and save that as your "Before". Skip this if you are starting from scratch.
4. **Jobs**: optional. List what people walk between, and how often.
5. **Improve**: look at the suggested layouts and apply the one you like.
6. **Share**: download or print a picture, with before and after if you like, and save a project file.

The **Help** button explains each step, and **Menu > Lessons** walks you through them on a practice project. **Menu** also has three example projects.

## Where your work is kept

- The planner saves as you go **in that browser on that computer**. It keeps one project this way. Clearing the browser's data removes it.
- To keep a copy, move to another computer or send it to someone, use **Menu > Save a project file** (Ctrl+S). Open it again with **Menu > Open a project file**.

## What it does not do

It checks the drawing, **not safety**. Library sizes and clearances are examples. Check real measurements, access, exits and your site's rules yourself. Sizes are rounded to the grid, which can be smaller than the real thing. Suggested layouts are good options, not proven best ones.

## For developers

Plain JavaScript with no dependencies. `index.html` is built from `src/`; do not edit it by hand.

```
python build.py          # writes index.html
python tests/check.py    # runs the checks
python tests/using.py    # drives the page with mouse, keyboard, touch and files
```

The checks need Python with Playwright:

```
pip install playwright
playwright install chromium
```

`reference/v8.1.html` is the earlier version, kept unchanged so the checks can compare against it. `PLAN.md` says what comes next.
