# Layout Planner

Arrange a workshop or warehouse floor, or plan the traffic around a whole site, on screen before moving anything heavy. You draw the floor, add benches, racking, bins and doors, say what people walk between, and it suggests layouts with less walking or more open floor.

## Open it

Download `index.html` and open it in a web browser. There is nothing to install, it works without a network, and nothing you type or load is uploaded.

## How it goes

The floor fills the screen. The tools are down the left side, and everything can be undone.

- **Things** is the list of benches, racking, bins, doors and more. Drag one onto the floor, or make your own.
- **Walls and doors** draws walls, rooms, pillars and fences, corner by corner, and has the doors and windows to go in them.
- **Bay** marks out a part of the floor and names it. **Walkway** draws the way people take. **Floor** sets the size, or traces a picture of a plan.
- **Buildings** adds buildings to a site. **Move buildings and bays** there unlocks them; they are locked the rest of the time. A new site starts unlocked.
- **Measure** gives distances, and has guide lines, jobs, walking figures, and what should be near or apart.
- **Mark up** draws and writes over the plan: pen, highlighter, ruler line, arrows, shapes and labels. The plan stays as it is, and the notes go with the file, for handing a plan back with what should change.
- Click anything to see its name, its size and what you can do with it. Press the size to type another. The rest is under **More**.
- The button at the bottom left says whether anything needs looking at.
- The faint tint on the floor is the space your objects need. Floor without it is free.
- **Layout** and **Traffic**, at the top, are two views of the same plan. Traffic has routes, walkways, crossings, areas and signs.
- Double-click a building to go inside. The trail at the top, or Esc, takes you back out.
- **Save version** keeps the plan as it is now, to go back to or compare with. Suggested layouts (experimental) are in the list beside it.
- **Print or share** prints a sheet, downloads a picture, or sends the whole plan.

**Projects** has the examples. **Help** has **Lessons** on a practice project, and **How it works**.

## Where your work is kept

- The planner saves as you go **in that browser on that computer**. Clearing the browser's data removes it. The line under the project name says what was saved.
- **Projects** lists your latest projects; **All my projects** there can copy or delete them. **New project** starts an empty one. Deleting cannot be undone.
- Examples, opening a project file and keeping a lesson's practice each start a new project and leave the one before as it was. An empty project is reused.
- Work saved by an earlier version appears as your first project.
- If one project is changed in two tabs, the second tab stops saving and asks whether to use the other version or keep its own as a copy.
- To keep a copy, move to another computer or send it to someone, use **Projects > Save a backup file** (Ctrl+S). Open it again with **Projects > Open a file**.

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
