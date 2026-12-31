# Layout Planner

Arrange a workshop or warehouse floor, or plan the traffic around a whole site, on screen before moving anything heavy. You draw the floor, add benches, racking, bins and doors, say what people walk between, and it suggests layouts with less walking or more open floor.

## Open it

Download `index.html` and open it in a web browser. There is nothing to install, it works without a network, and nothing you type or load is uploaded.

## How it goes

The floor fills the screen. The tools are down the left side, and everything can be undone.

- **Things** opens the list of benches, racking, bins, doors and more. Drag one onto the floor, or make your own.
- **Walls** draws walls, rooms, pillars and fences, corner by corner. Click one to see its length and angles.
- **Bay or building** draws named bays and whole buildings. Trace a picture of a plan from **Menu > Floor and site plan**.
- **Edit site** unlocks buildings, zones and bays so they can be moved, turned and resized. They are locked the rest of the time. A new site starts unlocked.
- The faint tint on the floor is the space your objects need. Floor without it is free.
- **Layout** and **Traffic**, at the top, are two views of the same plan. Traffic has routes, walkways, crossings, areas and signs.
- Double-click a building to go inside. The trail at the top, or Esc, takes you back out.
- **Share** downloads or prints a picture, or saves a project file.

**Menu** also has example projects, jobs and walking distances, suggested layouts (experimental), **Lessons** on a practice project, and **How everything works**.

## Where your work is kept

- The planner saves as you go **in that browser on that computer**. Clearing the browser's data removes it. The line under the project name says what was saved.
- **Menu > My projects** lists your projects, to open, copy or delete. **Menu > New project** starts an empty one. Deleting cannot be undone.
- Examples, opening a project file and keeping a lesson's practice each start a new project and leave the one before as it was. An empty project is reused.
- Work saved by an earlier version appears as your first project.
- If one project is changed in two tabs, the second tab stops saving and asks whether to use the other version or keep its own as a copy.
- To keep a copy, move to another computer or send it to someone, use **Menu > Save a project file** (Ctrl+S). Open it again with **Menu > Open a project file**.

## What it does not do

It checks the drawing, **not safety**. Library sizes and clearances are examples. Check real measurements, access, exits and your site's rules yourself. On the grid, objects are rounded up and the floor down to whole squares; doors and windows go to the nearest. Shapes you paint yourself are only as accurate as you draw them. Suggested layouts are good options, not proven best ones.

## For developers

Plain JavaScript with no dependencies. `index.html` is built from `src/`; do not edit it by hand.

```
python build.py          # writes index.html
python tests/check.py    # runs every check (several minutes)

```

The checks need Python with Playwright:

```
pip install playwright
playwright install chromium
```

`reference/v8.1.html` is the earlier version, kept unchanged so the checks can compare against it. `PLAN.md` says what comes next.
