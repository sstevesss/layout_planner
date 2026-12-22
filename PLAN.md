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

#### First try-out, 23 December 2026
The task: a 6.2 × 4.1 m garage with a table saw, bench, ten other things and two bikes. **It did not get a plan it would use.** It got through the floor and adding objects, then lost trust while arranging them.

"Confirmed" means reproduced in a clean browser or found in the code. "Reported" means only the newcomer saw it.

**Faults**

| | What happens | Checked |
|---|---|---|
| A | Anything that breaks a rule is not drawn on the floor, and neither is its amber outline. The newcomer once had seven of twelve objects invisible and thought they were deleted. | Confirmed, also in v8.1 |
| B | After an Undo, an object can be checked with the shape it had before it was edited, until the page is reloaded. A rack that must be against a wall then passes when it isn't. | Confirmed, also in v8.1 |
| C | An exclusion zone can run through a wall or outside the building and still get "Everything fits". Right for a hazard, wrong for "I need clear space here". | Confirmed |
| D | The printed sheet can say "Everything fits" at the bottom and "1 rule not met, 1 can't be reached" at the top. | Confirmed in the code |
| E | "You're looking at another layout" stays up after Back to mine. | Confirmed |
| F | Ctrl+A selects the words on the page, not the objects. | Confirmed |

**Where it got stuck**

| | What happened |
|---|---|
| G | Could not say "keep 2.4 m clear in front and behind". Simple box offers only 1 m; the shape editor jumps from 2 m to 3 m, and its side buttons add and remove squares where a setting was expected. |
| H | "No layout found" did not say which object was the problem, and suggested a longer search that only shows in Advanced. |
| I | New objects land anywhere, or go to Put aside without it being noticed: the timber rack mid-floor, the bikes at the wrong end. |
| J | "Against a wall" is buried in the shape editor. No way was found to say "near the roller door". |
| K | Doors were painted as keep-clear patches, because step 1 doesn't mention that doors are objects. |
| L | 6.2 × 4.1 m became 6 × 4 m even on the finest grid. |
| M | "Put aside" and "Show" in the check list jump to step 3. Operator spaces turn off again after a reload. (Reported) |
| N | Unclear words: operator space, exclusion zone, dead space, cells, per shift, area preference, "the walkway width you chose" (it never chose one), "1 note" against "1 to fix". |
| O | Printing compares with "Before optimise" by default, which it didn't know it had. |

**Looked for and missing**
- Needed: table saw, pillar drill, bandsaw, lathe, dust extractor, timber rack and bikes in the library; clear space for long boards; sizes and gaps on the printed sheet.
- Would be nice: sockets, two layouts side by side on screen, put everything aside at once.

**What helped:** the notes about rounding, painting with Fill rect, Undo, Look and Back to mine, and finding the project still there after a reload.

**Limits:** one agent, one task. Drop-down lists did not show in its browser, so its jobs and rules are not a fair test.

### Phase 2b: Fix what the first try-out found
1. Always draw every placed object, with the amber outline on those that need attention (A). Use the current shape after Undo (B).
2. Make the screen and the sheet agree (D, E), and make Ctrl+A select the objects (F).
3. One plain "Space to keep clear" setting: type a distance for front, back, left and right. It must be inside the room, and it is separate from a hazard zone (C, G).
4. When nothing is found, name the objects that would not go in and offer the next step as a button (H).
5. Ask where a new object goes, or put it somewhere sensible, and say when it was put aside (I). Put "against a wall" and "near…" on the simple box (J).
6. Add home and small-workshop machines to the library, and offer doors in step 1 (K).
7. Put sizes and gaps on the printed sheet, and choose the comparison openly (O).
8. Go through the words (N), then exact room sizes (L).

Each fault gets a test that fails on the version before. Then repeat the try-out with a new agent and the same garage.

**Done when:** a new agent gets a garage plan it would print, and nothing in A to H comes up again.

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
