# 5S Layout Planner: improvement plan

Based on reading v8.1 and running it in a browser on 22 December 2026.

## Where it is now

The planner already does the hard part. You draw a floor, add objects, describe jobs, and it suggests layouts with less walking or more open space. In the workshop example it cut walking from 526 m to between 121 and 138 m per shift, in about a second. The before-and-after sheet is good enough to show people today.

What holds it back is trust, clutter, and code that is hard to change safely.

**Keep:** the optimiser, the six-step flow, drafts that allow conflicts, saved layouts, the export sheet, and the single file that works offline with no install.

## What I found

### Wrong or misleading results

| # | Problem | Evidence |
|---|---|---|
| 1 | A machine's exclusion zone can cover the green walkway and still get "No geometric conflicts" | The hydraulic press did this in some suggested options, and in the example's starting layout. The forklift charger does it in the yard example's starting layout. |
| 2 | Sizes round to the nearest grid cell, often **down** | On the 0.5 m grid, 1.2 × 0.7 m becomes 1 × 0.5 m, and 0.6 × 0.6 m becomes 0.5 × 0.5 m. A layout can pass here and not fit in real life. |
| 3 | Optimiser results aren't marked out of date | After I changed a job's frequency and added a wall, the old options and their "76% less walking" stayed up as current. |

### Lost work

| # | Problem | Evidence |
|---|---|---|
| 4 | Arrow keys can push an object off the drawing, out of sight | A bench reached column 126 of a 36-column floor. It was flagged for attention, but still counted as placed. |
| 5 | Undo doesn't bring back a removed site plan | Removed the plan, pressed undo, and the image was gone. |
| 6 | Each arrow press uses one of only 60 undo steps | 20 nudges used 20 steps, so fine positioning wipes out earlier history. |
| 7 | There is one autosave slot per browser | From the code: two tabs, or two projects, overwrite each other. |

### Hard to use

| # | Problem | Evidence |
|---|---|---|
| 8 | The floating Layout Tools box covers important buttons | At 1440 × 850 it hides **Apply this layout**, **Back to current** and the issues button, plus part of the floor. |
| 9 | Too many control areas | Header, steps, side panel, status bar, score bar and floating box, with overlapping jobs. |
| 10 | Mixed wording | Pin and Fix mean the same thing. So do Put aside and Staging. There is both a "v8 guide" and "Help". |
| 11 | Cramped on small screens | On a tablet, the box covers the status and score bars. A 1366 × 680 laptop window needs page scrolling. |
| 12 | Weak keyboard and screen reader support | The floor can't be reached by keyboard, and about half the form fields have no proper label. |

### Hard to change

About 5,100 lines sit in one file. Versions 8 and 8.1 replace around 30 earlier functions from the outside instead of editing them, and some functions have been wrapped twice. There are no tests. This is the main reason fixes are likely to break something else.

## The plan

### Phase 1: Make it safe to change (built)
- Put the original v8.1 in the repo untouched, as the reference copy.
- Split the code into modules: optimiser, project data, checks, drawing, panels, tutorials.
- Fold the v8 and v8.1 patches into the functions they replace.
- Add a build step that still produces **one offline HTML file**.
- Add tests for the optimiser, the checks, and opening old project files.

**Done when:** the built file behaves like v8.1, opens v8.1 projects, and tests run on every push.

### Phase 2: Make the results trustworthy (built)
- Flag exclusion zones over walkways and keep-clear areas, and stop the optimiser suggesting them (1).
- Store the real measurements. Round up for checks, and show both sizes when they differ (2).
- Mark results out of date when anything they depend on changes, and block Apply until rerun (3).
- Keep objects on the drawing, restore site plans on undo, and group nudges into one undo step (4, 5, 6).
- Support several named projects, and warn when one is open in two tabs (7).

**Done when:** every problem from 1 to 7 has a test that fails on v8.1 and passes here.

### Next: Watch someone new use it
Do this before building more, and again after each big change.
- A fresh agent gets the page and a reason to use it (planning their own workshop), and nothing about how it works. It does not see the code, this plan or the README.
- It uses the page as a person would: looking at the screen, clicking and typing. It notes what it expected before each step and what happened.
- Collect: where it got stuck, what was not intuitive, what did not work as expected, and what it looked for that is not there.
- Check each finding by hand before acting on it, then use the list to reorder the phases below.
- An agent is patient and reads everything, so it will miss some of what stops real people. Follow up with two or three colleagues.

**Done when:** there is a checked, ranked list of findings, and the phases below have been updated from it.

### Phase 3: Make it easy to use (partly done with the new look: fixed toolbar, one help guide, plainer words, named controls, small screens)
- Replace the floating box with one fixed toolbar and a selection panel that never covers the floor (8, 9).
- Show only the controls the current step needs.
- Use one word for each idea, and merge the two guides (10).
- Shorten the first run: enter room size, add objects, see a layout.
- Fix laptop and tablet layouts, labels and keyboard access (11, 12).

**Done when:** someone who has never seen it can go from blank floor to printed sheet without help. Try it with two or three colleagues.

### Phase 4: Make it more useful at work
Choose from these after people have used Phase 3:
- A move list: what goes where, in what order, to get from before to after.
- Your own saved object library, shareable as a file.
- Cost or time saved per year, from walking distance.
- A 5S audit checklist and action list attached to the layout.
- Finer positioning than the grid allows.

## Not planned
Accounts, a server, live collaboration and 3D. They would end the "one file, works offline" advantage.

## Not tested yet
Paper printing, a real touchscreen, mouse dragging, the tutorials from start to finish, saving and reopening a project file through the menus, and whether your work computer's browser restricts anything.
