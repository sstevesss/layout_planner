# 5S Layout Planner: improvement plan

Based on reading v8.1 and running it in a browser on 22 December 2026.

## What it is for

Organising and planning operations: where things go, how work flows, and how vehicles and goods get in, around and out. That comes first in what is built and in what the screen shows.

Safety is an add-on that is always there but easy to deal with. A strip above Back and Next, on every step of both views, shows one suggestion at a time: do it, leave it for later (the last step brings it back), or say it is not needed. It suits the step and whatever is picked. Three hard rules stay in the main list even when a site gives its reason: can’t see, can’t load; routes through areas for people; routes into buildings. People matters, such as training records and inductions, would be an add-on too, and are not planned yet.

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

### First: a map of every feature, and menus that are tight (asked for by the owner, 1 January 2027; starts when the weekly limit resets at 3 pm)

The owner's words in short: nobody should click through several menus for everyday things, and each menu should hold only what belongs together. The day's additions showed the strain: the bottom bar grew so full that it hid the count of things to look at. **No new features until this is done.** It takes in "How many clicks away is it?" below.

The app counts as an **alpha** (the owner, 1 January 2027): having to learn a thing again is no argument against moving it. Beta starts when the owner is happy and coworkers test it in earnest; their feedback shapes 1.0. See `DESIGN.md`.

1. [x] **The map.** Every feature and every way to it: where it is, clicks from the plain screen (and from a thing, bay, wall, walkway, route or building chosen), scrolling and typing counted apart, at 1366 wide and on a phone. Also what is offered in more than one place, and what nothing hints at. Made by going through the running app, not from the code alone.
   - [x] In the repo since 1 January 2027: `docs/app-model.md`, `docs/features.json`, `tests/model.py`. Brought up to date after the menus moved. Left: a check that finds a new button missing from it, and the clicks on a phone counted again.
   - **A model of the app for future agents** (asked for by the owner): what the app is made of, how the parts relate, the names in the code for each, where each is kept and which functions to go through; and every feature tied to its code and its checks (`features.json`). Goes into the repo with a line in CLAUDE.md that points to it, and a check in `tests/` that fails when it names something that is gone or a new button is missing from it.
2. [x] **How often each is wanted**, in four: all the time, every session, now and then, seldom. Our judgement from the try-outs; the owner corrects it.
   - [x] **Research into good interface design** for beginners and older people. No study covers layout tools, and most pages were read as digests, so these are good guides and not proof. What it adds to the rules below:
     - Words on buttons; only a few icons (close, undo, plus, minus, bin) do without. A tooltip does not count.
     - The same verb (move, turn, copy, take away, name, size) sits in the same place for a thing, bay, wall and route, at any width.
     - What changes, changes where the person is looking. Our bottom bar changes far from the thing that was clicked.
     - Grey what will work later and say what it needs; hide what never can. If more is grey than not, show a shorter set.
     - Every panel, tool and mode shows its name and a plain way out. Undo never surprises after opening one.
     - Nothing that needs a tour to be understood.
     - Judge by: done or not, first place looked, wrong openings, scrolling, distance from the thing. Clicks come last.
     - All moves in one go, before people get used to it; each command keeps its picture and word.
     - [ ] Before building, or as soon as people are back: five people, ten jobs, pictures on paper, "where would you press first?". What two of five miss is done again.
   - [x] **`DESIGN.md`**: the design principles agents and people go by from now on, with how firm each is. Its two proposed rules (softer icons, the sets of sizes) were accepted with the new look.
   - [ ] Check every box for a size or an angle against `DESIGN.md` rule 30: does it take `3.5 m`, `3,5` and `3500 mm`, and say how it was read?
3. [x] **Three looks at it, apart from each other**: a workshop supervisor, a designer of simple tools, and someone with fresh eyes who gets only the list of features and sorts it into groups without seeing our menus. Kept apart: what they expected and did not find, and ideas given because they were asked. Then each sees the others' and answers once.
   - [x] **What can be cut** (asked by the owner, 1 January 2027). Agreed with the proposal and built. A saved plan that uses an old thing still opens and shows it.
     - Superseded: painting green walkways (in Layout and in Traffic) by drawn walkways; "Named areas" by bays; the before and after steps in "Things on the plan" by Saved layouts and Share; "Drawing size" in squares by floors in metres.
     - Folded into one: "near", "apart", "keep within", "keep away" and "keep apart" (three tools for one wish); the rest of Paint floor, once a floor's outline and a keep clear area can be drawn by corners (not yet, so it stays till then).
     - Second doors to one thing: most of "Floor and site plan" (wall, door, walkway, outside), "Print" and "Save a project file" in Saved layouts, Snap in View, Barrier in Walls, Pin in the Name window.
     - Perhaps not needed: Simple and Advanced, once what is seldom used has its own place.
4. [x] **One proposal**, by these rules:
   - **Easy to find and concise come before fewest clicks** (the owner's rule, 1 January 2027). One click more is fine if it makes a thing easier to find or a menu tighter. Several more is not: what sits four clicks away is hardly ever easy to find either, so it is moved, not excused.
   - All the time: in sight, or one click from the thing itself. Every session: two at most. Never through two menus.
   - One home for each thing. A second way in only where people looked for it.
   - A menu holds what answers one question ("what can I do with this", "what can I add", "what do I hand over") and is named so.
   - For every button added to a bar, one goes, or moves deeper. What is seldom used leaves the bars.
   - Nothing only behind a right click, a double click or a key. Four at most in the small bar. Places stay steady.
   - Nothing is taken out of the app without the owner's yes.
   - **In short:** "Menu" goes. In its place: Projects; Save version with its list; Help; Print or share. Tools on the left: Choose, Things, Walls and doors, Bay, Walkway, Buildings, Floor, Measure (Traffic: Route, Area, Walkway, Crossing, Sign, Barrier, Written plan, Measure), each ready as soon as it is pressed, with its panel beside it. Beside what is chosen: its name and size, which can be pressed, and four words with Remove last; the rest under More. The bottom bar never changes: Check (one list), Snap, Show, zoom, Fit. All 159 features have a home.
   - **Costs:** a row, notes, angle, pin, favourite, figures, and a bay's near or apart, send and compare each take one click more.
   - [ ] **Dragging bare floor** still draws a box round several things, and a hand button beside the zoom moves the view (the strip's "Move about" is gone). Watch coworkers: if they drag bare floor to move the view, swap the two.
   - [x] A building that does not fit has the fix in the same window. A walkway is drawn click by click, like a wall.
5. [x] **Before and after pictures** (a mockup that can be pressed; the owner chose both, 1 January 2027: "way better") of the main screen, each bar and each menu, with the clicks for the twenty commonest jobs before and after. The owner chooses before anything is built.
6. [x] **Built: the new menus and the new look.** **Desktop first** (the owner): a phone keeps working, no more.
   - Costs, as agreed: a row, notes, angle, pin, favourite, figures, and a bay's near or apart, send and compare take one click more.
   - A walkway's card has its width as the number to press, not as a word, so that sharp or round corners keep their place.
   - Plans with painted walkways, named areas or the older kinds of distance still open, show and count them.
   - Left:
     - [ ] New things get names that can be told apart (Workbench 2).
     - [ ] Versions while in a building or on the site: say whose they are, and never look empty only because of where you stand.
     - [ ] On a phone: which tools come first in the strip.
     - [ ] "Drag something from the list" shows also when no list is open.
     - [ ] The trail at the top starts with an arrow when there is no site before it.

### Next up: research the foundations (asked for by the owner, 1 January 2027)

We have looked into traffic rules and other planning programs, never into the trade itself. Round 10 showed the cost: Compare drove a machine in sideways and measured walks from nowhere. New features that rest on a judgement about floors wait for the topic they need; faults and work already begun carry on.

Each topic has to answer questions this plan has open, give its sources, say how sure it is, and keep "a rule here in Australia", "a guide" and "someone's habit" apart. Australian sources first. A finding ends as one of: change this in the app, a number to use (with its source), a question for the supervisors at work, or nothing to do.

- [x] R1. **How layouts are planned and compared by those who do it for a living.** Which things have to be near each other, flow, choosing between options, what is decided first. Feeds: Compare, before and after, the order the app leads people through, what the optimiser is for.
- [x] R1b. **The field itself: textbooks and research papers on layout planning (asked for by the owner).** The core methods, step by step, how options are judged, computer methods and why industry seldom uses them. The test of it: if it does not come up with Muther's Systematic Layout Planning by itself, the search looked in the wrong places and is done again. (The researcher was not told the name.)
- [x] R2. **The numbers.** Bays for heavy machines, trucks and utes, room round them, doors, aisles, walkways, benches, racking, turning and swept paths. Feeds: every default size, gap and warning, and the red stripes nobody could explain.
- [x] R3. **How people new to software draw and move things to scale.** Snapping, turning, handles, undo, modes, touch, older people. Feeds: turning that seems to slide, small bars whose buttons move, where Things and Gates are looked for, the phone.
- [x] R4. **How a repair workshop runs from day to day.** Jobs through bays, parts, tools, waiting, wash and dirty work, what goes wrong with a layout after a year. Feeds: jobs and walking, sets for whole bays, what a standard bay holds.
- [x] R5. **How a case is put to a boss, and what makes it believed.** Feeds: both sheets.
- [x] R6. **The methods under the bonnet.** Swept paths, smooth paths, comparing layouts by search, reading a wall plan from a picture. Feeds: the way in, walkways, the optimiser, floor plan import (e9).
- Each researcher keeps a wishlist of works behind a paywall or login; the owner has offered to source them. They come together as one list, most useful first, and what arrives is read before R7.
- [ ] R7. **Bring it together.** One list of findings here, the plan put in a new order by it, and a short list of questions only the people at work can answer.

#### Ready to start at 1:40 pm, 1 January (the 5-hour limit is new then, the weekly one ends at 3 pm)

Side by side, each in a copy of its own where it changes the app. Every helper commits after each finished item, so that none loses work to a limit.

- Researchers: R4 (a repair workshop day by day), R5 (putting a case to a boss), R6 (methods), and the works on the wishlist that have arrived in `process-archive/foundations/pdfs`.
- **Reading the owner's 13 PDFs: read, do not skim** (the owner's rule: on another project skimming missed the best parts). Text is ready in `process-archive/foundations/text`; open the PDF's own page where a figure, chart or near-empty page matters. Rules for every reader:
  1. Read the contents first and list every chapter, with a word on what it could be good for here, also where nobody asked for it.
  2. Then read from first page to last, in order, in pieces. Searching for words is only for finding a place again. Skip only indexes, reference lists and exercises, and say what was skipped and why.
  3. Write notes after each chapter, with page numbers, before going on. So a limit loses nothing, and the next reader starts where the notes end.
  4. Two lists: what we were looking for, and **what we were not looking for but is useful or surprising**. An empty second list means read again.
  5. End with a table: each chapter, read in full, in part or not at all. Claude then checks three places at random against the notes.
  - Readers: (1) Muther's book to about page 210; (2) the rest of it and the presentation of the method; (3) the work environment code, warehouse traffic guide, bus workshop practice, both transport specifications on parking, the wiring rules; (4) the literature review, Oh Snap, drag and drop for older people, the shop clusters. Last, if the limit allows: Tompkins.
  - Two files are not what their names say: Tompkins is the **instructor's manual**, not the textbook; the wiring rules are 36 pages only, so clause 2.10.2.2 may be missing.
- Builders: (a) things turn where they sit, with the pivot shown, and the small bar's buttons keep their places; (b) near and apart with a reason, first step: say it, see it, print it, kept so that the optimiser can aim for it next (item 12 below); (c) walkways step 4: joins, doors, yard to building; (d) the figures from R2, each checked against its source first.
- Then join, run everything, and look at pictures.

#### What the first topics found (1 January 2027)

R1b passed its test: Systematic Layout Planning came first, unprompted. Full reports with sources are kept outside the repo. None of it was tested on our own users, and a good part is borrowed from factories or from other kinds of program.

Changes it points to, in the order they look worth doing:

1. [x] **Near and apart, with a reason.** The heart of the field's core method: "Welding and fuel: keep apart, sparks", "Parts store near the bays, fetched all day". Said in a line, drawn on the floor when asked for, and printed on the sheets. Light enough for ten minutes; nobody has tested that, so testers have to.
    - Built (1 January 2027, `28n-near-apart.js`): said by clicking the other place or from a list, three choices and a reason; lines on the drawing for what is chosen, or all with a View switch; a short list on the sheet. A wall between meets "apart"; a light hint when most are "must". Far and close are judged by a third of the floor's longer side: our own choice, called a guide.
    - [ ] Left: wishes between floors or from the yard into a building; in favourites, sent bays, Compare and the traffic sheets; the distance while dragging; a button for a building chosen in Layout; testers.
2. [x] **Everything turns where it sits**, the quarter turn too, with the pivot shown (1 January 2027, `22e-turn-here.js`). Left: bays and buildings sit on whole squares, so a quarter turn can shift one by up to half a square.
3. [x] **Buttons on the small bar keep their places** (built for things and walkways; Traffic's bottom bar still varies); what cannot be used is grey, not gone. Words rather than bare signs; the half circle of icons has to be looked at again, as older people understood 38% of icons without words and 71% with.
4. [ ] **Getting in and out, not only fitting.** Room to line up outside a door, and where it has to reverse, in Compare. The figures come from R2.
5. [ ] **Must-haves first, then the rest in words.** Compare already gives no total and names no winner, which the sources support strongly: weights are guesses and hide what was traded. Keep it so. Add yes or no lines for what a bay must have.
6. [ ] **A tap for every drag** on a phone (tap the thing, tap where it goes), and targets of about 44 px.
7. [ ] **Measure once, then the tool is put away**, or stays in plain words beside the pointer. Nothing only behind a double or right click.
8. [ ] **What has to fit, before arranging**: a list of what is needed and its floor, against the floor there is.
9. [ ] **Distances from two walls**, printed, to mark the plan out on the real floor with tape.
10. [ ] **The commonest errands**, a few, in place of every job; and say that walking figures rest on the jobs typed in.
11. [ ] **Checks a drawing can show**: hot work near fuel or oil, no door for people, people and vehicles through one door. One at a time, in the strip.
12. [ ] **Muther's closeness method as an aim of the optimiser (asked for by the owner, 1 January, "unless we see good reasons to do otherwise").** Beside walking and free floor, a third thing to aim for: near and apart. It stands on item 1, whose wishes are its input.
    - A wish is between two places (a bay, a thing, a door, an area), with how much it matters and why: must be near, better near, nice to have near, does not matter, keep apart. These are his closeness ratings in plain words, with the reasons he asks for.
    - Measured as people go, round walls and through doors, not as the crow flies. Keeping apart is measured straight, as sparks and noise do not walk.
    - The result says which wishes are met, half met and broken, by name, before any figure. The figure is a guide for comparing two layouts of the same place and says so. Weights are guesses, so they are few, shown, and a broken "must" is never hidden by a good total.
    - The person chooses what it aims for, or it shows one good layout for each aim side by side, which says more than one blend.
    - Also shown for a layout made by hand, so that it is of use without the search.
    - Before building: read his own rating rules in the book (first on the wishlist), as we have only summaries. Reasons to stop: testers cannot fill in the wishes in ten minutes, or its layouts are no better by eye than the walking ones.
    - Results on the examples are held; a new aim must leave the old ones as they are.
13. [ ] **The optimiser's own figure**: its single figure hides trade-offs. Show a few different layouts with what each is good and bad at; no study was found where a better score gave a better workplace.

The numbers (R2), against what the app uses. Only the truck figures come from an Australian Standard read first hand (AS 2890.2:2018, marked below); many others come from summaries, so each is checked against its source before it goes in:

- [x] **Mobile machine, 6 x 2.5 m, is far too small** (built as new things beside it: excavator 9.5 x 3, loader 8.5 x 3 with its bucket, haul truck 12 x 7.5; heights not yet) for what comes into such a workshop. Offer kinds with their heights: a 20 t excavator about 9.5 x 3, a mid-size loader about 8.4 x 2.75, a large haul truck about 12 x 7.5.
- [x] **Trucks by length** (AS 2890.2:2018, checked): small rigid 6.4, medium rigid 8.8, heavy rigid 12.5, semi 20, B-double 26, road trains 36.5 and 53.5 m; 2.5 m wide, the small one 2.3. Ours to put right in `TRUCK_LONG`: semi and container 19 to 20; rigid 10 is between two classes; **"B-double or road train" is 26 m, far too short for a road train**, so split it (keep the key `roadtrain` for saved work). The Truck in Things, 9 m, is a medium rigid and no more. Low loader: no figure found, keep as an example. Buses 12.5 and 14.5 m.
- [x] **Room to load a truck** (same standard, checked): at least 3.5 m wide and as long as the truck. The app already warns when the truck does not fit a loading area (`tooSmallFor`), but asks for only 2.5 m, the truck's own width: make it 3.5. Not for repair bays. Waiting trucks clear of the way in and out; the driver's side on the inside of a reversing turn.
- [x] **Truck roads are wider in bends** (same standard, checked). Straight: 3.5 m one way, 6.5 m two-way, so our 4 and 7 (rigid) and 4.5 and 8 (semi) have room to spare. At an inside radius of 40 to 49 m a semi needs 5.2 m one way and 8.1 m two-way, or 10.1 m where drivers cannot see each other; tighter bends have to be worked out from the turning path. Say so where a truck route bends.
- [ ] Height a truck needs: 4.5 m, small rigid 3.5, tall loads 4.8. For doors and anything overhead, once doors have a height.
- [ ] Doors with a height, and wider choices than 4 m.
- [ ] Racking aisle: 3 m suits a reach truck; a counterbalance forklift is said to need 3.5 to 4.5 m (from a seller of racking).
- [ ] To add: gas bottle store (no source read yet), battery charging as a thing. Switchboard, eyewash and shower are in; their 1 m in front is second hand or our own.
- [ ] Turning radii for a turning check: car about 6 m; checked in the standard: small rigid 7.1, medium 10, heavy rigid, semi and B-double 12.5, road trains 15. A 25 m turning circle is kinder to tyres and paving for the big ones.
- [ ] The 1 m in front of cabinets, press, grinder, sink and first aid rests on nothing found. Call it our own habit, and let it be changed.
- Borne out: walkway 1 m, pedestrian door 1 m, ute, forklift.

Only the people at work can say (to be asked in R7): which machines come in, and with what fitted; how much room round one in pieces; what must never stand side by side; what settles it between two bays, and what the boss asks; back in or drive through; which narrow gaps are dead space; what blocks a bay most.

Not found by anyone: a guide to comparing two repair bays, an Australian design guide for heavy equipment workshops, a study of beginners drawing floors to scale. For these the supervisors at work are the best source there is.

#### What the owner's 13 books and papers add (1 January 2027)

Read front to back by four readers, notes with page numbers kept outside the repo; about ten places checked against the sources. Most drawings in Muther's book were read as text only. The wiring rules were a sample and hold no clearances. Tompkins is the instructor's manual.

For near and apart, and the optimiser's aim (items 1 and 12 above):
- [ ] Muther's values: must be near 4, then 3, 2, 1, does not matter 0, apart -1, strongly apart about -3. Few should be "must": 2 to 5 in 100 pairs, about half or more do not matter; beginners overdo it. A light hint when most wishes are musts.
- [ ] **"Apart" often means a wall or extraction between, not distance.** Then two things may stand close. Ask which, and let a wall between meet it.
- [ ] Raters do best as a small team of supervisors and leading hands, with plain meanings and a few pairs rated first as a yardstick.
- [ ] Two layouts within about 12 to 15% of each other are a tie, and anything unacceptable rules a layout out whatever its total. Say "about the same" and never crown a winner on less. Score today's layout as one of the choices.
- [ ] Distance between middles misleads for L shapes and understates travel (the manual; the review). Ours goes as people walk: keep it so.
- [ ] Less walking saves much less time or money than the metres suggest. Say metres, not savings.
- [ ] The best place for something everybody uses is the weighted middle of where they are: a cheap hint, "the parts store would be nearest to all three bays about here".

For planning by hand:
- [ ] **Snap generously**: with 24 people of 65 to 86, accepting a piece at 80% over its place in place of 95% cut later corrections from 1.33 to 0.25. Poor sight mattered most; being used to touch screens did not.
- [ ] Snapping that holds at the line and then catches up needs no "off" key (18 adults on a touch table: corners placed in 1.7 s, not 3.5). But placing just beside a line got about half as slow again: try it where Alt cannot be held, on phones.
- [ ] A machine's true footprint: doors that swing, travel, the operator's side, bins. Muther's shop figures: about 0.46 m round three sides, 0.61 m on the operator's side, then 1.3 to 1.8 times for aisles and the rest; main aisles 15 to 20% of a factory floor. American and general, so a guide only.
- [ ] Routes drawn on their own floor plan are understood by supervisors better than tables.
- [ ] His short method was made for a supervisor laying out their own area: six steps. Compare it with the order our app leads people through.

To print:
- [ ] **A plan for the wall**: fire equipment, exits, assembly point, as Safe Work Australia's code for facilities describes.
- [ ] **What moves**: each thing, from where, to where, what it needs (power, air), in what order, with a box to tick.
- [ ] A line for who has agreed, on the boss's sheet.
- [ ] His 23 things commonly forgotten in a detailed layout, as a check before printing (in our own words).

Figures, Australian guides: walkway at least 0.6 m, so our 1 m is roomier; lines at least 50 mm wide; 1.8 m between facing lockers, 0.9 m from lockers to a seat or wall; light by task; dock distance marks every metre.

#### What R4, R5 and R6 found (1 January 2027)

R4, a repair workshop's day. Overseas and mining sources mostly, one of them a simulation; no measured share of blocked bays was found, and technicians' own forums would not open. Ask the supervisors before building on it.
- [ ] **The space between heavy bays is worked in**: stair platforms, wheel dollies, cabinets, parts taken off. Let it be planned as a laydown place beside a bay, not shown as a gap. Ready for Compare and for whole-bay sets.
- [ ] **Somewhere for a machine that waits**, for parts or for the wash. In one simulated loader workshop 22% of jobs waited on parts (about 2.4 hours) and 14% queued to wash; American fleets like 1.5 to 2 bays for each technician. Show bays tied up beside bays at work.
- [ ] Yard starter set or checklist: broken down, ready to go, used tyres, racks of components, machines kept for parts, waste oil by the oil store.
- [ ] Walk from each bay to parts, said for every bay. Quick jobs near parts.

R5, a case to a boss. No study was about layouts; the rest is carried over.
- [ ] Before and after: at most three gains, each as now and then; what gets worse with the answer beside it; what it takes, by our own people or by others; who was asked; a trial and how to go back. Small extras can weaken a case.
- [ ] A range round a best guess in place of a vague warning (a study of 5,780 people: a range cost next to no trust, vague words did). Round figures, the source said once.
- [ ] A cost line: a range with its source, or "not priced yet". Never our own guess.
- [ ] Comparing two bays: same rounding, still no score, add who was asked and what the chosen bay needs.
- [ ] Ask at work: is there a form for proposals, is payback wanted, what can be approved on the spot, what was last refused and why.

R6, methods.
- [x] **"Can it get round here?"**: drive the front axle along a path; each part behind follows it, body drawn round it. Our own working from the standard's sizes gives its swept circles to within 0.15 m (15.43 for 15.3, 21.66 for 21.6, 27.66 for 27.8, 26.54 for 26.6). In a tight 90 degree bend a semi cuts in by about 4.2 m, a B-double about 5.6 m (with assumed couplings: do again with the real ones). Backing in: draw the way out and play it backwards. Not laid over a real template, so never say that it meets the standard. Room round the path: 0.5 m in one council's rules; changeable, called a guide.
    - Built (1 January 2027, `24c-swept-path.js`, `25e-truck-room.js`): "Room it takes" on a truck route.
    - [ ] Left: backing in; laying it over a real turning template; printing it; its hits in "things to look at"; one route driven on into the next; a building with no inside counts as solid, so a route into it "hits" it; some trailer overhangs are our estimates.
- [ ] Suggestions: several that differ on purpose (a third of the things elsewhere, within 15% of the best), broken musts counted before any total.
- [ ] Floor plan from a picture: trace over it. Straighten by four corners, scale by two clicks and a second measure as a check, with snapping. Finding walls by itself comes later, if at all.
- Walking lines: keep the way they are drawn now.

#### Send feedback, as an email ready to go (the owner's idea, 1 January 2027)

People trying the app press a button, answer a few questions, add what they like, and get an email to send. Wanted soon: the next questions can only be answered by them.

Built 1 January 2027: `28o-feedback.js`; the questions and their date are at its top. Opened so far only by a test reader, not by Outlook.

- [x] A button "Send feedback" in the Menu, never a window that pops up by itself. All of it on one short page: three or four questions we want answered just now, each with easy choices and room for words, then "Anything else?". Nothing has to be filled in.
- [x] It makes an `.eml` file (plain text, made offline, with `X-Unsent: 1` so that Outlook opens it as a draft). `.msg` is Outlook's own format and much harder to write. A browser cannot open it by itself: the person clicks the download, so the page says so.
- [x] Beside it, for where that fails: "Copy the text", and a link that opens a new email with the same text (short answers only, as such links have a limit).
- [x] **The To line is left empty** and the page says to put in the address they were given. No address in the app or the repo.
- [x] The same headings in the same order every time, with a fixed first line in the subject, so that answers can be gathered and counted. At the end: the app's version, browser, screen size, layout or traffic view.
- [x] The person sees the whole text before it goes. A picture or the project itself goes along only when they tick it, off at first; names of sites and people may be in it, and it says so.
- [x] Questions live in one short list in the code, with a date, so that they are easy to change. First set, from what only the people at work can say: which machines come in and with what fitted; what must never stand side by side; what blocks a bay most; what the boss asks before saying yes. And always: what were you trying to do, and where did you get stuck?
- [ ] To try on the work computers first: does classic Outlook open it as a draft, does the new Outlook, does the web one; is an `.eml` download let through.

#### How many clicks away is it? (asked for by the owner, 1 January 2027; a later pass)

The owner could not find the sheet for the boss: it is behind a bay, then Compare, then the bottom of a panel, and nothing on the main screen hints at it.

- [ ] List every feature with the fewest clicks to it from the plain screen with nothing chosen and no menu open, and the same on a phone. Count scrolling, and having to draw or choose something first, on their own.
- [ ] Beside each, how often a supervisor would want it, and whether anything on the way hints that it is there. Clicks alone mislead: three plain steps beat one hidden behind a sign nobody knows.
- [ ] What is wanted often and is far or unhinted moves up; what is wanted seldom may go deeper, so that the main screen stays calm.
- [ ] Testers are asked to find things, not told where they are, and the first place they look is written down. That place is where it should be, or where it should point from.
- [ ] Known already: offer the sheet for the boss from Share as well; Draw a walkway is under Paint floor; the example with a yard is only in the menu.
- Goes after today's work has settled, and before the next round of testers. R3 (fixed places, words on buttons) feeds it.

#### Markup: drawing over the plan (the owner's idea, 1 January 2027)

- [x] **Mark up** on the strip, in Layout and Traffic (`03c-markup.js`): pen, highlighter, ruler line that says its length, arrow, box, circle, label, rubber, move. Seven colours, and a slider for the width in pixels: the same width at every zoom (the owner, 1 January 2027). The ink is a canvas of its own over the floor's, so drawing never draws the floor again, and a line is smoothed as it is drawn. A layer of its own on every floor: nothing is blocked or counted by it. It goes with the file (`needs` 9, so versions before it refuse the file rather than drop the notes), shows or hides under Show, and prints when ticked. Other floors with markup on them are named in the panel.
- [x] **Labels are signs that open** (the owner, 1 January 2027): a small round sign in the label's colour, open when pointed at, pinned open by a click, in Layout and Traffic as well as in Mark up. Pins go with the file. On paper a short label is written where it is; one wider than 230 pixels, or of more than one line, is a letter there with its words under the drawing (`MARK_NOTE`). Letters, as the traffic plan uses numbers for what there is to look at. Try the limit on a real printout.
- [x] **Text** (the owner, 2 January 2027): plain letters on the plan with nothing behind them, in as many lines as are typed. Always there, on the screen and on paper.
- [ ] Left: who wrote each piece and when; ticking one off as done; markup on a building's inside seen from the site; turning a label. Wait for what people ask for.

#### Ground surfaces (from the owner's question about physicallybased.info, 1 January 2027)

- [x] **Ground** (2 January 2027, `03d-ground.js`; the owner: "it's actually important to differentiate between earth, road and hardstand"). Sealed road, hardstand, gravel, bare earth, grass, trees or garden, water. Outlines with corners, or strips of a given width, in metres; a tool of its own in Layout and in Traffic; under everything; in the key of printed sheets.
  - How strongly it shows is a slider under Show, from a plain white floor to full colour (the owner's idea).
  - It also says something: small-wheeled machines over gravel or softer, heavy vehicles over earth or grass, and anything through water are listed under To look at, also while it is not shown. No figures, as no source for any was read.
- [ ] Ground, not yet: seen round a building while inside it; the slope of the ground, and which way water runs; soft ground counted by the optimiser; ground read from OpenStreetMap when a site is brought in; a traced outline that follows a wall or a fence by itself.
  - physicallybased.info has measured colours for concrete, fresh asphalt, grass and sand, free to use without conditions (CC0). They are in linear light, so convert them to screen colours, then lighten. It has nothing for gravel or painted steel. The rest of it (shine, metal, lenses, lamps) is for 3D pictures, which this app does not make.

#### Written plan moves to Print or share (the owner's idea, 1 January 2027)

- [x] Done 2 January 2027 (`drawWrittenCard`, `openWritten` in `26-traffic-written.js`). It shows where there is a traffic plan, or Traffic is open. Take **Written plan** off the strip in Traffic and put it with **Print or share**. Its details are only printed with the traffic plan and help answer the checklist; the app's own warnings never read them. Not folded into the safety strip: the vehicle list and sign-in steps are not safety alone. Its ways in from elsewhere (lessons, the start of a traffic plan, the checklist, lines that say what is missing) must follow it, and the wording says what it is for: the page that prints with the drawing.
  - The owner: make people aware of it before they share, very easy to see, and plainly optional. So it stands at the top of the Share window, filled in or not, tagged **Optional**, with one line on why it is worth doing and how much of it is done. Nothing waits for it: sharing works without opening it.

#### A file ending of our own (asked by the owner, 1 January 2027)

- [ ] For when coworkers start testing: project files named with an ending of their own (`.layout`, say), the same JSON inside, so that they are easy to spot and nobody opens one as text. Old `.json` files must always open. Try first whether the mail filter at work lets the ending through. A double click cannot open one in a web page; an installed version of the page could. Until then: `.json`, with a clear name.

#### A proper set of examples to browse (asked for by the owner, 1 January 2027)

Today there are five: workshop bay, forklift yard, storage area, a site and a warehouse, as names in a menu. The owner wants a wide range, from a small bay to a sprawling site, kept and browsed the way the owner's monotile sculptor does it.

What that one does well, to borrow:
- One **New** window to start from anything: plain, a ready-made design, a file, or one of the latest. Every design is a **picture with a name and a few words**, not a name in a list.
- Starting something new never asks and never loses anything: what was open is kept, and Undo brings it back. A design opened only to look at does not fill the list; it is kept once it is changed.
- **My designs** has pictures too: open, rename, duplicate, delete with Undo, save versions, back up all in one file.
- The ready-made ones are made by a script (`tools/make_starters.py`), pictures and all, so they can be made again when the app changes.

To build:
- [x] **The first whole site: "Large equipment dealer, with traffic"** (under Projects, 1 January 2027, `27h-example-dealer.js`). 14 buildings with insides, yards, fences, parking and truck routes on 702 by 392 m, in squares of 1 m. Traced from a survey photo in true metres: the scale was tried against the registered areas of five lots (within 0.03% in length), and each roof edge against the photo (to the nearest metre). What is inside, and where doors are, is made up. No names and no photo in it.
  - Learnt: a map's own metres are not metres on the ground. Ours were 0.26% too long north to south until the shape of the earth was counted in. Anything that takes a scale from a map (the aerial photo idea, OpenStreetMap) must do the same.
  - **In full detail, 2 January 2027** (`27i-dealer-yard.js`), as an example of how far a plan can be taken: about 140 pieces of ground, rows of parking, sheds, tanks, fences, crossings, lights and goods in the yards, measured off the survey photo. Later changes (earth in the back yard, loading zones, green walkways) were placed by eye from a newer picture. Posts at the corners of buildings are guesses: too small to see from above.
  - On a printed plan a name too long for its own area is left out where it would lie on another; buildings are always named. [ ] Say on the sheet which were left out.
  - [ ] Its loading zones have no route to them and no driver safety zone: ask someone who knows the site how trucks get there.
  - Left: buildings on a site stand on whole squares, so on a large site their edges are only to the nearest metre. A new site made in the app can be 220 squares each way at most; this one is larger because it is written in code.
- [ ] A **New** window: an empty floor, trace a plan, or an example, in groups by size (a bay, a building, a yard, a whole site), each with a picture, its size and one line on what it shows.
- [ ] The same pictures on your own projects.
- [ ] **Small**: a welding bay, a wash bay, a tyre and service bay, a tool store, a service bay for one big machine with its laydown space.
- [ ] **Medium**: a fabrication workshop, a workshop of several service bays round a shared aisle, a parts warehouse with goods in and out, a hire or service yard.
- [ ] **Large**: a sprawling site of several buildings: workshop, warehouse, wash and fuel, parking, gates, its traffic routes, signs and crossings, and **a two-storey office with a lab on the top floor**. Everything properly laid out inside: stairs that line up, a way to every room and door, lab benches with room to work, sinks, a fume cupboard on an outside wall, chemicals stored apart, and a second way out.
- [ ] Each one good enough to copy from: nothing to look at in its checks, unless it is a messy "before" on purpose, which says so and comes with its tidied "after".
- [ ] Walls as lines, areas at true sizes and some at an angle: none of it painted squares, so that the examples show what the app does now. Sizes from the research notes above, said to be examples and never rules. No business names.
- [ ] Made by a script with their pictures. A check opens every one, goes into every building and storey, and finds nothing wrong. Mind the size of the page and how long the big one takes to open.
- [ ] The optimiser's stored results stay tied to the three old ones, kept for the checks even where the new ones replace them in the window.
- Needs things the library does not have yet: lab bench, fume cupboard, sink, desks, meeting table, toilets, kitchen. They are worth having anyway.
- Goes after the new menus have settled. Bays people can keep and share are in Favourites already; whether good example bays should be offered there too is worth trying.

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

#### Second and third try-outs, 23 December 2026
**Describing a day's jobs** (repair workshop, six jobs). It got an answer it mostly believed, but entering jobs was clunky: 21 clicks for a nine-stop job, plus 16 first to name the racks and benches, then 9 to add one forgotten step.

| | What happened | Checked |
|---|---|---|
| P | Two racks are listed as "Parts rack · r1fj" and "· vn09". Nobody can tell which is which, and a name given to one never shows on the drawing. | Confirmed |
| Q | Every step is a drop-down list. It tried clicking objects on the drawing, clicking between two steps, and dragging a step. None work. | Confirmed |
| R | The step's buttons cover its name, appear only under the mouse, and the step jumps away after each move. | Confirmed |
| S | A copied job has the same colour as the first, so their lines can't be told apart. One job can't be followed on its own. | Confirmed |
| T | After typing a number, the first click elsewhere is lost, because the list is redrawn. | Confirmed in the code |
| U | "0 m" between two things used from the same spot looks broken. Why a route goes the long way round is not shown. | Reported |
| V | Could not ask for "move only one or two things". It pinned everything else by hand. | Confirmed |
| W | Once a week has to be typed as 0.2 a shift. No second person, carrying or waiting. | Confirmed |

**Changing someone else's layout** (loading yard, before a meeting). It would not have taken the before-and-after sheet to the meeting.

| | What happened | Checked |
|---|---|---|
| X | "Save as 'Before'" keeps only where objects stood. When the floor was changed and a rack deleted, the "Before" changed too. | Confirmed in the code |
| Y | Undoing far enough removes saved layouts. | Confirmed in the code |
| Z | No way to measure a distance ("is the cage 3 m from the charger?"). | Confirmed |
| AA | The sheet doesn't say what changed: lane wider, patch added, rack gone, baler new. | Confirmed |
| AB | Painting the lane covered the walkway crossing, without a word. | Reported |
| AC | "Overlaps a wall, keep-clear area or outside floor" doesn't say which. | Confirmed in the code |
| AD | The Delete key puts aside; the Delete button removes. | Confirmed |
| AE | "Can't be compared: … changed since /shift" is garbled, and shows beside "same as current". | Confirmed |
| AF | A new job appears below the visible list, so the button seems to do nothing. | Reported |

### Phase 2b: Fix what the try-outs found

**Status, 23 December 2026:** all eleven items are done and live. The garage try-out has been repeated (below). Still to repeat: the jobs sequence and someone else's layout.

#### Garage again, 23 December 2026
14 of 16 things went in, and it got a checked layout, a better option, a distance and a preview of the sheet. It would use the plan "only as a rough start": the timber rack and planer were left out. In order of importance:

| | What happened | Checked |
|---|---|---|
| AG | A first aid kit "did not fit" on a floor with plenty of room. Things that must be against a wall are added after free-standing ones have taken the walls (bikes, for example), so there is no free wall. Fixed: it says there is no free wall left, and Make room moves one or two other things. | Confirmed: repeated with a fire extinguisher, shelving and tool chest |
| AH | "Keep near" is only in Simple box. It is not in the library form, Edit or the Measure bar, so the extractor and bikes ended up in odd places. | Reported |
| AI | The "did not fit" words stay in step 2 after the thing is on the floor, and "No layout found" stays after the floor changes. | Reported |
| AJ | The sheet says "Everything fits on the drawing" and lists things that are put aside in its key. Fixed: it names what is left out. | Confirmed |
| AK | A label says "1.8 × 1 m with working space" while the strip to keep clear is 5.6 m long. Fixed. | Confirmed |
| AL | Two messages were drawn over each other after "Use this layout". The preview says landscape when the picture is taller than wide. | Reported |
| AM | In the new floor box, a note appears while typing and moves the next field. Clicking a thin wall to place a door can miss without a message. | Reported |
| AN | No sink or first aid kit in the library (both added). No object sizes on the drawing itself. | Reported |
| AO | Words still unclear: "Put aside", "exclusion zone" against "keep clear", "5S", "toolbox talks", and one "cells" in the drawing size. | Reported |

1. Always draw every placed object, with the amber outline on those that need attention (A). Use the current shape after Undo (B).
2. Make the screen and the sheet agree (D, E), and make Ctrl+A select the objects (F).
3. One plain "Space to keep clear" setting: type a distance for front, back, left and right. It must be inside the room, and it is separate from a hazard zone (C, G).
4. When nothing is found, name the objects that would not go in and offer the next step as a button (H).
5. Ask where a new object goes, or put it somewhere sensible, and say when it was put aside (I). Put "against a wall" and "near…" on the simple box (J).
6. Add home and small-workshop machines to the library, and offer doors in step 1 (K).
7. Put sizes and gaps on the printed sheet, and choose the comparison openly (O).
8. Go through the words (N), then exact room sizes (L).

9. Jobs: click the stops on the floor, plain names for things that are alike, easy inserting and moving, one job at a time on the drawing (P to U, W, AF).
10. Saved layouts keep everything: floor, objects and jobs. Undo never removes one. The sheet uses them and lists what changed (X, Y, AA, AE).
11. Measure a distance (Z). Move at most so many things (V). Say which problem it is, and one meaning for Delete (AB to AD).

Each fault gets a test that fails on the version before. Then repeat the try-out with a new agent and the same garage.

**Done when:** a new agent gets a garage plan it would print, and nothing in A to H comes up again.

### Phase 2c: The owner's ideas, 23 December 2026
1. **Work areas in job sequences (built).** A stop can be the area where the thing is being worked on, not only an object. Click a named area while choosing stops, or drag a new work area on the floor. Walking is measured to the middle of the area.
2. **Deselect (built).** A Deselect button, a click anywhere off the objects, and Esc.
3. **A switch for every kind of zone (built)** under View: named areas, green walkways, keep clear, exclusion zones, working space, space to keep clear, too narrow to walk. The View button shows when something is hidden. The switches change the screen only, not the checks or the sheet.
4. **Traffic plan (built).** A mode of its own for vehicles and people: vehicle routes with a width and direction, crossings, signs and barriers; warnings where a route crosses a walkway without a crossing or is too tight; the search keeps objects off routes; and a traffic management plan sheet to print. It is a planning aid and does not claim to meet any regulation.

### Phase 2d: A full traffic management plan
**What it is based on.** Australian guidance sets what the plan covers. Read in full: SafeWork NSW's sample traffic management plan, its road freight, forklift and mobile plant pages, and WorkSafe Victoria's forklift and quarry traffic pages. UK HSE pages are used only for wider good practice, and anything from them is labelled as good practice. Safe Work Australia's guides and Queensland's template could not be opened, so they still need reading. Caterpillar and its Australian dealers: nothing about traffic plans was found on the pages that could be opened.

**No Australian source read gives a distance, route width or speed.** The planner must not present one as a rule. Widths it starts with are examples, and the minimum distance from mobile plant is left for the business to fill in.

1. **First question (built).** A new project asks: arrange a layout, or plan the traffic? The answer sets the steps shown. Either can be opened from the other at any time, on the same drawing.
2. **Kinds of traffic (built).** For any industrial site, from an equipment workshop to a large warehouse. Cars and utes, delivery vans, rigid trucks, semi-trailers, low loaders, waste, fuel and emergency vehicles; forklifts, reach trucks, pallet trucks, telehandlers; loaders, skid steers, excavators, dozers, graders, dump trucks, cranes and elevating work platforms. How many a day and when they are busiest. People on foot use the green walkways.
3. **Areas (built).** Also overhead cranes, lifting areas, service bays, machine testing, loading docks, racking, picking and packing, sorting and battery charging. Loading and unloading, driver safety zone, trucks waiting, mobile plant working, mobile plant only, people only, no go, reversing, turning, parking (cars, heavy vehicles and plant kept apart), goods and stockpiles, dangerous goods, fuel and wash, overhead hazard, emergency assembly. A loading area says what is unloaded, how, who may enter, and when.
4. **Points (built).** Vehicle entry and exit, people's entry, sign in, radio call point, spotter, boom gate, speed hump, wheel stops, light, spill kit.
5. **More to look at (built).** Loading with no driver safety zone; a walkway through a loading or plant area; cars and heavy vehicles parked together; a dead end with nowhere to turn; no vehicle entry, no people's entry or no assembly point; reversing with no marked area.
6. **The written plan (built).** Business, site, hours, review date, sign in, protective clothing, speed limit, radio channel, busy times, delivery driver rules, loading rules, mobile plant rules, who is responsible, who was consulted, training, emergencies, sign-off.
7. **A checklist (built)** that fills in what the drawing already shows and asks the rest: yes, no or does not apply.
8. **To print (built).** The drawing with its key, the written plan, the checklist, and a one-page sheet to hand to a delivery driver.

The plan is a planning aid. It says so, and does not claim to meet any law.

#### What each area does, agreed by a panel, 23 December 2026
Three agents (workshop foreman, lean manufacturing specialist, health, safety and environment specialist) answered blind, then again after reading each other. Their views are judgement, not a source.

The owner's rule for driver safety zones: the driver stays there while someone else loads the parked truck, and must be able to see it. It is a property of where the zone goes. The planner does not ask who loads.

Built:
- [x] Buildings and obstacles are solid in both views
- [x] The view of a parked truck shows while a driver safety zone is being placed or moved. Walls and tall things inside the loading area count too, and an area too small for its truck is flagged
- [x] People beside plant with no barrier or wall between; routes that pass through work areas; tall machines under overhead hazards; reversing where people walk; loading areas no longer count as somewhere for a truck to turn
- [x] A driver's walk to the safety zone that crosses vehicles away from a crossing
- [x] Hot work, kept from touching fuel, dangerous goods and charging; routes and goods over floor marked keep clear
- [x] "Accept" with a reason and a name. It is printed, and comes back if the drawing changes there
- [x] A list of what the planner has not checked

The main list says whether the plan works. Safety suggestions are in the strip.

Later, for the safety add-on, after 2e:
- [ ] Blind corners, crossings and doorways, using a distance the site types
- [ ] A distance the site types between dangerous goods, fuel, hot work, charging and assembly
- [ ] Not agreed: which other areas and points to add (waste oil, break room, tagged-out machines, drains, first aid, eyewash)

All three would block: a safety score, a green tick, any built-in distance, and "add a crossing" offered where a walkway runs along a route.

### Phase 2e: A site with places inside it
The owner's idea, 23 December 2026. Two levels that work the same way. The **site** has buildings, yards and other places, with people, machines and vehicles moving between and around them. Zoom in on a **place** and it has a layout and traffic of its own. Layout owns objects, traffic owns routes, at both levels.

How it would work:
- Mark a building or yard on the site, then open it (double-click, or "Open"). The site's name stays at the top as the way back.
- Each place has its own floor with its own square size, so a yard can use 1 m squares and a workshop 0.25 m or 0.5 m.
- Doors and gates join the levels. A door is one thing, shown on both. A route that reaches it on the site carries on inside.
- The site shows a small, faded picture of what is inside each place. Inside, the edge shows what is just outside each door.
- Moving or turning a building on the site leaves its inside as it was.
- Layout, Traffic, the safety strip and printing work the same at both levels. Printing can be the site, one place, or all of it.
- Going in is one movement, not a change of screen: the roof lifts off and the view zooms until the building fits. Zoom is then free inside, but moving about is held loosely to the place and a good strip around it, so nobody drifts off to another building. Further out is faint, not hidden. How far and how firm gets tuned once the real thing is built. A button and a key zoom back out. With reduced motion set on the device, it jumps instead.
- Roofs can be switched on and off on the site. So can the smaller routes and objects inside each place.
- A building can have several storeys, one shown at a time. Stairs, lifts and ramps join them as doors join the levels.
- The whole project is held at once. Places not being worked on are drawn from a ready-made picture, and walking distances and better layouts are only worked out for the place that is open.
- Two levels only: no places inside places.
- A project made before this opens as it is, as a single place. It can be put into a site later.

Order of work:
- [x] Saving: a site that holds places, with old projects opening unchanged
- [x] Zoom into a place and back out, with roofs and the inside switched on and off (to tune: how much of the outside shows round a place)
- [x] Storeys, joined by stairs, lifts and ramps (still to do: ones that stop part way up, and jobs that go between storeys)
- [x] Doors and gates shared by both levels
- [x] Vehicle routes that carry on through a door, with the same trips on both sides
- [ ] Walking jobs that carry on through a door or up the stairs
- [ ] Example: a site with a yard, a workshop and a warehouse
- [ ] Print the site and its places together

### Phase 2f: What the optimiser is for

From the owner: walking and open space alone are too limited, and the optimiser works on the place that is open (an area, building or storey), not everything at once. At site level it arranges yards, parking, storage, gates and routes; buildings, doors and gates stay put unless someone releases them.

Agreed by the foreman, lean and safety panel over four rounds (practical and then abstract, each blind first), 23 December 2026. It is their judgement, not a source.

**What it lives by:** show people what their floor makes easy, what it makes hard and what else it could be, then let them decide.

**Principles, from a bench to a whole site**
1. Make the right way the easy way. People do what the floor makes easy, whatever the sign says.
2. Put together what helps; keep apart what harms or gets in the way.
3. Let everything come, go and get out without something else having to move.
4. Leave room for the bad day and for changed minds.
5. Let people see what is happening and what is coming. (A flat plan shows this poorly, so it is shown, not scored.)

**Two aims under all the others**
- **Work that is not stopped.** Count the places a trip may be stopped: a vehicle route crossed, a tight squeeze, an area that is usually full in the way. Each kind apart, never added up.
- **Room to change.** Which named things would still fit, with a way in, moving nothing. Open space is a question until someone says what it is for.

Walking stays, as one line among others. It stands in for interruption and strain, and is a real cost when a load is carried or the trip repeats all shift.

**Order of work**
1. **Limits first, honestly.** Working space, keep-out zones, vehicle routes, ways out. Never traded for shorter walking and never dropped quietly. A layout that breaks one is marked "doesn't meet your limits". Nothing marked reads "not checked", never as a pass. Results say what they rest on ("6 jobs and 2 vehicle routes you entered") and which things no job uses yet.
2. **"Find room for..."** Pick a thing or a size. Shows every spot where it fits today with a way in, and the largest clear space, moving nothing. Picking a spot marks it as an area that is then kept clear. Needs no jobs.
3. **Crossings** of job paths and vehicle routes, counted in the search and marked on the floor. Trips and vehicle times side by side, never multiplied, never called risk.
4. **Blocked in.** One tick on an area: "Is this usually full?"
5. **One question instead of the goal list:** "What is bothering you most here?" Too much walking or carrying / People and vehicles in each other's way / Things get blocked in / Work goes back and forth / Need room for something (what, how big, beside what) / A bit of everything. Then "How much can move?" Everything not chosen is guarded: if it gets worse, the card says so. Up to three clearly different layouts beside today's, fewest moves always among them, each with what gets better, what gets worse and the move list. Small differences say "about the same".
6. **How the load moves** on a job step: nothing carried, by hand, trolley, forklift, crane. Unanswered is "not said". Carrying is shown apart from walking.
7. **What if** on the finished layouts, not in the search: a bay is full, a door is shut, one job is much more common. Said by name: "This one still works with the side door shut; the other one blocks the wash bay."
8. **"What's wrong with it?"** when a layout is turned down, with one tap to make the answer a rule or a pin.

Later: the biggest thing that comes in, with its turn; doubling back and busy spots, shown only.

**Never:** an overall, safety or risk score; money or time saved; floor used; tracking people; hidden weights; refusing to run until questions are answered.

**Where they differed:** the foreman puts the crew first and visitors last; the safety specialist puts whoever is most exposed first. Common ground: the crew decides what suits the work, but nobody's convenience is paid for with someone else's exposure. In practice, who loses is said on the card.

**What the engine review found, 23 December 2026** (one agent, measured on the three examples and made-up warehouses). The base is sound for small and medium places: only legal moves, true walking paths, options checked before they are offered. Not ready for more aims until the score lives in one place. A 100 x 60 m warehouse at 0.5 m squares takes minutes. Full report in the project archive.

Fixed straight away:
- [x] "Maximise open space" could offer less than there already was. The search now looks at the largest clear rectangle itself. Yard, eight runs: 115 m² every time (was 94.5 to 115).
- [x] Exclusion zones were overcharged in the quick estimate, though people walk round them. Yard walking: 582 m in all eight runs (was 584 to 588).
- [x] Before and after are measured on the same floor, with vehicle routes kept clear in both.
- [x] A card for open space says what happens to walking.
- [x] Balanced weighs "belongs in this area" against open space too. Without that, it bought space by moving things out of their areas.

Engine work, in order, before or alongside the steps above:
1. Stored results for the examples with fixed random numbers, so any later change shows.
2. One list of what is measured (unit, how, quick estimate), used by both searches, the "before" figure and the cards. Results stay identical.
3. Metres and square metres throughout: results shift with square size, painted areas count twice, walking reads up to a square or two short, and Balanced ignores the walkway level.
4. Estimate distances round inner walls. Finish with the best single move, which still improved 10 of 10 results.
5. Limits, then counted stops, then "what is bothering you most?" with everything else guarded: one main aim with limits, never hidden weights.
6. Speed: work out only what a move touches, run rounds side by side, and make the few-moves search keep to its time.
7. Spare units: say which are never used, or share trips across them.

"What if" can come straight after "blocked in", as it is the same calculation on a finished layout. Crossings are shown and counted on finished layouts first, and go into the search after step 5. Arranging a whole site is a different problem: few large shapes, door-to-door routes, starting from the few-moves search.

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

### Try-outs, round 1 (four newcomers: supervisor, business owner, lean specialist, older layperson)

After every three or four medium or bigger changes, four fresh testers use the planner with no help. What round 1 led to:

- [x] Racking can stand away from a wall, with one click
- [x] A service bay in the library, with its way in kept clear
- [x] Turning an object beside a wall keeps it on the floor
- [x] A layout saved before the jobs were entered is measured with them
- [x] "Draw a building" on the site's first step; double-click to end a route stays on the site; typing in a number box replaces the number; the Auto goal note keeps up; "Same walking" in place of 0%
- [x] Improve leaves walking room round what people work at or drive in (their own walkway width), says what it assumed, does not boast about 0 m, and offers "Try moving 2 things"
- [x] Each option says which bays can't be driven to from a door, and the ones that can come first
- [x] Goods in and goods out in the library, pulled towards a door you can drive through, with the way in left open
- [ ] Improve aims for a clear way to a door during the search, not only checks it afterwards
- [x] Bays lined up in a row, facing the same way
- [ ] An option that adds objects says so first ("adds 4 racks")
- [ ] A result line on the sheet even when it is a rough draft, and what was assumed
- [ ] "That is fine here" for a layout problem, such as a vehicle parked behind its own door
- [ ] "Can't be reached" names what is in the way
- [ ] Walking as minutes, with a speed people set; capacity and cost for a business case
- [x] Words under the small pictures above the floor, and larger small print in the panels
- [ ] Larger small print on the printed sheet, and words on the pictures when the floor is narrower than about 780 pixels
- [ ] More heavy equipment in the library; Building higher in the list of kinds

- [ ] The other wishes: a "what if we move to a bigger site" view, a sheet shaped like a slide, figures as a spreadsheet, a stopwatch or pedometer figure beside the worked-out one
- [ ] The library makes it plainer that something was added; the print preview can be read before it is sent
- [ ] "Everything fits" while an exclusion zone goes through a wall: decide what it should say
- [ ] To look into: the print preview may count problems differently from the screen

### Try-outs, round 2 (four new people of the same kinds, after storeys, shared doors, believable suggestions and goods)

Nobody would let it design the floor yet; all of them would use it to measure, compare and argue over a layout. What it led to:

- [x] "Anything" never does worse than moving a few things: the small-move search runs as part of it, from today's layout and from the best one found, and pressing the button again never gives less
- [x] Add a building from the layout side (step 1, or by searching the library for "shed", "building", "upstairs" and the like), with its storeys
- [x] "Draw what's outside": a floor already drawn becomes a building on a bigger site
- [x] What stands inside walls stays in that room when better layouts are looked for
- [x] Options that shorten walking only by taking goods away from the door are left out, and a goods space far from the door says so
- [x] The button above the floor no longer says "Everything fits" when a bay can't be driven to
- [x] An arrow at the drive-in end of a service bay; stairs offer to add a storey; a door added from the site asks which sort
- [x] The Safety box is smaller on short screens; Open this place is at the top; a building's name shows as it is typed
- [x] Deleting the last of something takes its card away; "stands on its own" is in the check list too; the library picks what was typed; a plain table and cupboard
- [x] Racking, bays and benches in rows, not scattered: storage side by side or back to back with an aisle in front, the rest in line with room between; a tick box turns it off
- [ ] Rows that also line up with each other, with one straight main aisle from the door, and a count of pallet positions
- [ ] New things added to a floor with a shed go inside it, not round the yard
- [ ] A painted shed with a gap left for its door is not seen as a room, so its things can still be moved out
- [x] A job stop shared evenly over every rack (or bench, or bay), not only the nearest; the job says when it counts just one
- [ ] A share of the picks for each rack, for fast and slow movers
- [x] Several searches at once on computers that can, up to six, and the pick no longer throws out a good layout for goods a few metres further from the door
- [ ] Answers still vary from press to press (about 500 to 700 m on the warehouse floor), as neat rows and goods near the door are traded against walking: show that trade on the option cards
- [ ] The walk or drive from the door to goods in, counted; loads and trolleys weighted
- [ ] What a walking figure assumes, beside the figure (one way, no walk back, nothing from the door)
- [ ] Walking for each job on each option, and today's open space beside the new one
- [ ] "Some searches couldn't fit everything" says what to do about it
- [ ] Fixed services (power, air, extraction) that machines have to stay near
- [ ] Ask for a project's name at the start, so two are not both "Untitled work area"
- [ ] A drawn drive path from the gate to the door to the bay

### Said "not yet", to come back to

- [ ] Inside a place, how much of the outside shows (about 2 m now; 20 m felt right in the model) and how firmly panning is held
- [ ] Stairs, lifts and ramps that stop part way up
- [ ] With roofs off, the site shows the lowest storey only: let people pick
- [ ] Undo for removing a storey
- [ ] Doors on storeys other than the lowest, such as a dock or a ramp higher up
- [ ] A building resized on the site offers to resize its inside
- [ ] Walking jobs that go through doors and between storeys (also in 2e)
- [ ] A building with an inside says so before it is deleted
- [ ] Inside a place, step 1 should not be called Site; (Open this place is now at the top of its panel)
- [ ] Undo of a door added from the site without going inside
- [ ] An older copy of the page left open drops places when it saves: nothing can be changed in the old copy, but the live page could say when it is out of date

### The main aim, set by the owner on 23 December 2026: a canvas for planning by hand
The app is first of all a comfortable place to lay out a workshop, yard or worksite by hand. People will want to move things themselves, and that must take no effort. "Find better layouts" stays as an experiment: something to be curious about, try and give feedback on, until it has been tested on real sites.

- [x] Go through everything done by hand (add, move, turn, resize, copy, line up, label, undo) beside a slide program: count the clicks, note every refusal, jump and surprise, and fix the worst first
- The aim in one line: what good site-planning software does, for people who are not confident with software, by dragging and dropping, with real measurements
- Corrected by the owner on 24 December 2026: slides were used only because nothing better was on hand. They are not the model to copy or the rival to beat. What people very likely enjoyed was the drag and drop. So shortcuts and right-click menus are extras; nothing may depend on knowing them, and everything has a visible way to do it
- [ ] Draw a rectangle straight on the floor, then say what it is, or leave it a plain box
- [x] Pull an edge or corner to resize, with the size in metres showing as it goes, or type the exact size
- [ ] A finer grid for closer accuracy, that does not get in the way or slow anything down
- [ ] Nothing refuses a move or jumps back: put it where it was dropped and say what is wrong
- [ ] Better layouts is marked experimental and is off the main path; its results never read as advice
- [ ] A way to give feedback on it, that works without an account (the owner to choose where it goes)
- [ ] Setting up the place is part of it: the shell of a building, and the paths and features that are already fixed, go in without effort
- [ ] Experiment: bring in a floor plan or a fire escape plan (a picture), set the scale from a known length, and have the walls and openings found. The person checks and corrects before it becomes the floor. Escape plans are not always to scale, so check a second length as well. The picture never leaves the computer
  - One plan for each building on a site, and for each storey, each with its own scale: open the building and bring it in there. A plan of the whole site gives the yard and the outlines of the buildings
- [ ] Experiment: start a site from an address or coordinates, with the building outlines taken from OpenStreetMap at true scale. First find out whether a few real industrial sites are drawn well enough to use, and read its rules on use and credit. It needs internet and sends the address to an outside service, so it is optional and says so; the rest of the app stays offline
  - [ ] **The state's own aerial photos (the owner's idea, 1 January 2027).** The NSW Government's map viewer (SDT Explorer) opens without a login. Looked at for an industrial area: photos at about 7 cm a pixel, so sheds, fences and parked machines are plain to see; a browser may fetch the pictures and the lot boundaries directly. No building outlines found in the open services: those would be traced, or come from OpenStreetMap. Could be: type an address, the photo lies under the site at true scale with the lot boundary on it, then draw the buildings over it. NSW only; needs the internet and sends the place to an outside service. **First: may we?** The services say © Department of Customer Service and the terms for use in another app were not found. Works today by hand: a screenshot into Trace a floor plan, with the scale set from a known length.
  - The person's own browser asks the map service and draws the outlines, so there is no server to run. Test first: does the free service accept requests from the published page and from a copy opened as a file, and do work networks block it
- [ ] Bays in line with doors: first as help while dragging by hand, then in the search

#### By hand beside a slide program: what was found (23 December 2026)
Done with a real mouse and keyboard on a 30 × 20 m workshop. The slide program's side is from knowing how it works, not from timing it. "Nothing" means nothing happened and nothing was said.

| Doing it | Slide program | This app today |
|---|---|---|
| Drag something a little | moves | under one square is refused; one square down snapped back; one square across and down only went across |
| Resize by its corner | drag | the whole object moves instead |
| Resize another way | type a size | Edit, then "one or all?", then the shape editor |
| Copy, paste (Ctrl+C, Ctrl+V) | works | nothing (Ctrl+D and Copy work) |
| Drag a box round several | selects them | nothing |
| Backspace | deletes | nothing (Delete works) |
| Right-click | menu | nothing |
| Draw a rectangle on the floor | click and drag | only through a form |
| Write words on the floor | text box | no way to |
| Add three bays | copy and drag each | the app chose three scattered places, facing different ways, none in line with a door, under "Everything fits" |

What is already good: a 30 × 20 m shell with walls took 3 clicks, three roller doors 7, an office's walls 2 clicks and a drag, a walkway the same. Real sizes are shown on what is selected.

The slide program was only a yardstick for everyday drawing. In this order:

- [x] 0. Drag things from a list that is always in sight, straight onto the floor (24 December 2026). A click picks a thing up and the next click puts it down; with the keyboard, Enter puts it in a free spot. Doors catch the nearest wall. While a thing is red, the bar says why. Still to come: the traffic plan's own things, and things people made themselves, in the same list
- [x] 1. Dragging always goes where it is dropped, on the nearest square, and is drawn under the pointer. Lining up never pulls back. Several things move together on screen, and Esc puts them back
- [ ] 1b. Dragging to the edge of the view moves the view along, when zoomed in
- [x] 2. Pull edges and corners to resize, with the size in metres showing, and type an exact size; only this one unless asked. Undo keeps what was selected
- [ ] 2b. A job stop for "any" of a kind also counts the ones that have been resized
- [x] 2c. The mouse wheel zooms towards the pointer, and holding the middle button moves the view (asked for by the owner)
- [x] 3. Copy, paste, a box round several, Backspace, and a right-click menu (24 December 2026). A copy goes beside the first where it fits, and the next keeps the spacing the person gave it
- [ ] 4. Draw a rectangle on the floor, and write on it
- [ ] 5. Things added go where the person puts them: they follow the pointer, side by side when there are several. "Place all for me" stays as a choice
- [ ] 6. The search box in the library is ready to type in
- [ ] 7. The six steps become places to go, not an order to follow, with better layouts to one side as an experiment

### Redesign: the agreed plan (24 December 2026)
Agreed by the owner after a fresh agent planned it blind and then critiqued the first version. The question behind it: is a fixed canvas with menus on the left and top too constrained? On a 1366 × 768 laptop the floor gets about 45% of the screen. Both plans, made apart, came to the same likely answer: a canvas that fills the window, a slim tool strip with words that is always in sight, and one side panel only when needed. Not everything hidden as in online maps: those are for looking, this is for making. It would change the design rule "Nothing covers the floor".

- [x] **1. Drag and drop, and the basics.** Things dragged from a list that is always in sight, straight onto the floor. Then copy and paste, a box round several, Backspace, right-click; each also has a visible way
- [x] **2. Trial of true measurements,** on copies of real saved projects: sizes and positions in metres, the grid only a guide to catch on, walls as lines that can be moved and given a length. Today a 3.2 m bench takes 3.5 m on 0.5 m squares, and a drawing stops at 220 squares. *Go on when* old projects look and measure the same. If not, finer squares and a higher limit
- [x] **3. Short research, alongside 2.** About ten programs: premium site and warehouse planners, simple home planners made for beginners, a traffic plan tool, a game with a build mode. What do the good ones do, and how is it made easy? What do people hate, from 2 and 3 star reviews and forums, counted only when found in two places, with link and date? *Stop when* three in a row teach nothing new. Gives ten complaints to avoid and ten habits to copy. Then the panel, supervisor weighing most
- [x] **4. Three working mock-ups,** same workshop and tasks, going into a building included: today's screen tidied; panels that open and close as in online maps; the tool strip always in sight. Stand-in testers count clicks and find faults, and are not evidence of how it feels. **The owner chooses,** from one page. A tie goes to the cheapest. *Built 24 December 2026. **The owner chose screen 3, the tool strip, with the trail and bays: "that feels great, build that".*** One page kept off GitHub, same drawing engine under all three: true metres, sizes and gaps typed on the floor, walls whose ends are other walls so they cannot come apart (4,000 random pulls), outside walls locked until unlocked, lines of a kind that join themselves. Seven tasks tick themselves off and count clicks. Touch, printing, storeys and real saved projects are not in it
- [ ] **5. Drawing and accuracy:** drag to draw, guides on middles (doors too), typed sizes and gaps, and what step 2 found
- [ ] **6. The new screen, in pieces,** each pushed on its own: frame, tools, selection, traffic, share, small screens. The six steps go; better layouts, jobs and walking figures move to one side. About 360 named screen parts and 10,000 lines of checks lean on today's screen, so most of the work is there
- [ ] **7. The old screen goes.** *Done when* someone who is not good with software lays out their workshop without help
  - [x] a. Everyone gets the new screen and the switch goes (owner, 31 December). Compared control by control first: nothing could be reached only from the old one
  - [x] b. The checks moved over (31 December). The last 49 found five faults in the new screen, all put right: Traffic did nothing after a new site was made, Escape did not let go of a thing just dragged from the list, and on a tablet the bar under the floor ran off the side, also while a job's stops were clicked
  - [x] c. What only the old screen used is out (31 December): the step bar, Back and Next, the words that named steps, and every "which screen is it?". Pictures of 32 states in 6 window sizes were the same before and after. [ ] The styles still begin with `.new-screen`, which every page now has: harmless, to be folded in when the styles are next worked on

Most useful from the owner: watching one or two coworkers try the app cold, without helping.

#### Step 4: screen 3 reviewed (24 December 2026)
The owner leans to screen 3, the tool strip. Two stand-ins used it, a UI designer and a workshop supervisor, first blind and then answering each other. Both say it is the right frame. Faults marked * were repeated by hand afterwards.

**Agreed, in order** (all six done in the mock-up the same day, with the bar along the bottom; not in the real app)
- [x] 1. *Dragging a thing only ever moves it. On small things the sizing squares cover it, and a 0.4 m fire extinguisher became 4.2 m. Squares go outside the outline, and off things too small for them
- [x] 2. *The status says only what was checked. It said "Nothing in the way" with a forklift route 0.3 m from a parked vehicle
- [x] 3. *A room is one thing: click its bare floor to choose it, move it, take it away. A drawn room could only be got rid of with Undo
- [x] 4. The Door tool asks door or roller door, any width
- [x] 5. *Nothing covers the work, and closing a panel keeps the tool in use
- [x] 6. *A thing let go partly in a wall sits flush against it; it can still be dragged through on purpose. Copies land inside the building. Routes turn a corner in one drag

**Look and feel first (owner, 24 December 2026).** Only how it looks and handles is worked on until it feels right. New features wait, whoever asks for them.

**Going in and out** (asked for by the owner after trying screen 3, who says it feels really good; in the mock-up, 24 December 2026)
- [x] A trail along the top that grows as you go in, in place of a button for every building: Site > Workshop > Bay 1. Each name goes there; the small arrow beside it lists the others, with a Find box when there are more than eight
- [x] A third step: bays, marked on the floor without walls, and rooms. Double-click one to go in. The rest fades, and gaps are measured to the bay's edge
- [x] Going up a step, all doing the same: Esc, a click of the mouse wheel, the arrow at the start of the trail, or a double-click outside. Esc and the wheel first put down the tool or let go of what is chosen, so nobody is thrown out by accident. Holding the wheel and dragging still slides the view
- [x] A busy site of 26 buildings to try it with
- [ ] In the real app: bays must join up with the areas people already have saved, not be a second kind of thing

#### One plan, many views (set by the owner, 24 December 2026)
Going into a building or a bay changes what is on the screen, **never what is true.** The owner's example: a machine with an exclusion zone stands beside a bay. Working inside the bay must not let anyone forget that zone because it belongs to the workshop one step up.

**How it is kept true**
1. **A bay or a room is only a view.** What stands in it is on the building's floor, with the building's checks. Going in moves the camera and fades the rest. It never makes a floor of its own
2. **Only a building's storeys are floors of their own,** so anything that can cross a wall is worked out for the whole site (`20b-whole-site.js`) and handed to whichever floor is open
3. **The view may fade, never hide, what matters here.** Something outside that reaches in is drawn in full, with its name and where it is
4. **Said on both sides.** The bench in the zone and the machine whose zone it is both show it, wherever the person is standing
5. **What finds spots by itself obeys too:** adding, copying, lining up, better layouts. A person may still put a thing where they want: it is pointed out, not refused
6. **Totals say what they cover:** "in this bay" or "on the whole site"

**Ask these of every feature before building it**

| Question | For example | Today |
|---|---|---|
| Does it reach past an edge? | Exclusion zones, room to work, door swings, crane reach, noise, sparks | [x] Exclusion zones of things. [x] Marked areas and space to keep clear. `AREA_REACH` in `25c-zone-rules.js` says which kinds a wall stops: a new kind needs a decision there. [ ] Working space through a doorway is still an error |
| Does something move through the edge? | Routes, walkways, jobs, work flow, the way out | [x] Routes carry on through a shared door. [x] A route is checked against what stands just past its door, both ways. [ ] Jobs between floors |
| Is it above or below? | Crane hooks, mezzanines, tall racks, lifts | [ ] The drawing has no heights. Upper storeys are not checked against the ground |
| Does it measure? | Gaps, line-up guides, tape measure | [ ] Inside a bay, show the nearest real thing even when it is past the bay's edge. The mock-up stops at the edge, which would hide it |
| Does it count or judge? | "Nothing overlaps", walking, clear area, number of racks | The status looks at the whole building from inside a bay, and says "2 here, 1 elsewhere": [x] done for bays |
| Does it change more than is on the screen? | Moving a wall two rooms share, moving or deleting a bay or building, undo, Replace with | [ ] Say what else changes before it happens. [ ] Undo goes back to where the change was made |
| Does it pick or change many at once? | Select all, box select, copy, delete | [x] Select all takes what is in the bay. [x] So does a box drawn round things |
| Does it leave the app? | Print, picture, share | [x] The site's plan covers every floor, and one building says it is part of a larger site. [ ] A print of one bay shows what reaches in, and says it is part of a larger plan |
| Can someone say "that's fine"? | Accepting a warning | [x] Kept once for the whole site, and asked again if either side moves |

**Found while looking:** the app people use now had this fault between a site and its buildings. A machine in the yard could reach through a wall, and nothing was said inside. Areas in the open (a bay or a yard) that are gone into from the site also get a floor of their own today, so a thing could stand on the same spot twice.
- [x] Walls, buildings and solid obstacles stop an exclusion zone, on one floor or between floors, as nothing behind them can be affected. A doorway lets it through (the owner, after trying it). Any door counts as open, roller doors too; a window does not. Hard barriers drawn for traffic, and doors kept shut, to be worked out later
- [x] Where a zone does get through, it is seen from every floor at ground level, both ways, drawn with a name, and kept clear of when a spot is found automatically. The same spot used twice is pointed out
- [x] A bay or a yard opened on the site is a view of the site, not a floor of its own. Work already saved in one is left as it is

**The order for building screen 3 in the real app** (steps 5 and 6)
- [x] a. Checks that see the whole site
- [x] b1. The trail in today's screen: Site > Shed, with the other buildings in a list to go straight to. Up a step by Esc, a click of the wheel, the Site button or a double-click outside the walls
- [x] b2. Bays and areas as views of the floor they are on (`27f-bays.js`): double-click one or pick it from the trail. The view moves to it and the rest fades, but a machine outside that reaches in stays clear with its zone. The trail says "1 to look at here, 2 elsewhere". New things given a spot by themselves land in the bay. Works for areas on the traffic plan and those painted in the layout. An open bay that an earlier version gave a floor of its own still opens that way if anything is on it, so nothing is lost; an empty one is a view
- [ ] Bring the things on such an old floor across to the site, once positions are true metres and it can be done exactly
- [x] b3. On the new screen the site has a trail too, to go to any building or area. [ ] A Find box when there are more than eight
- [x] The check `search cancel` no longer depends on how fast the computer is, nor do four others like it
- [x] The workshop in the example site is a real building that can be gone into, and so is the store shed
- [x] The site's written plan and print cover what is inside buildings, or say what they leave out
- [x] The site's list on the screen counts what is inside the buildings as the print does, and goes there. [x] So do "Everything fits" in the layout view and the counts of routes, areas and signs
- [ ] The driver's sheet draws the site only. A drawing with tables can run onto a second, mostly blank page. An answer given inside a building can only be cleared there
- [x] The floor can be pulled about at any zoom, even when all of it is in view (the owner)
- [x] c. The frame, behind "Try the new screen" in the menu (`28-new-screen.js`, kept in `layout-planner-screen-v1`). It moves the existing parts and puts them back; it does not copy them. The floor's share of a 1366 x 768 window goes from 40% to 65%, or 80% with the list shut
- [x] c2. Lessons run on the new screen, help names no steps, messages keep off the buttons and tools, the project name has its room, and printing is checked against the old screen. [ ] Three messages in 07 and 21 still name steps (put right by `OLD_WORDS` on the new screen). [ ] A Note tool waits for the owner
- [ ] c3. For the owner: on the new screen Safety is a button with an amber dot in the strip, not words always in view. Is that present enough?
- [x] d1. Handling: dragging never resizes, flush to walls, copies take the nearest free spot in the same room
- [x] d2. Turn, Copy and Take away beside the thing (`28b-near-bar.js`), the one thing allowed over the floor. The rest of the actions stay in the bottom bar
- [ ] d3. Rooms as one thing, once walls are lines (e7)
- [ ] t4. What four new people found on the new screen (try-outs round 4, 30 December 2026). All four finished what they came for and would use it again; all called the amount of safety about right. In order, the supervisor first:
  - [x] A route's points go where they are dragged, not only along one line
  - [x] "Nothing can drive through there" says why: a route wider than its door, and by how much
  - [x] Dragging from the list fails after button text has been highlighted by accident
  - [x] The before-and-after sheet says what is still open (a route through racking), and "Everything fits" does not read as all clear when traffic has something
  - [x] Simple box is in the new screen's list and in the library when nothing matches; Find is emptied when the floor changes; [x] the library shows nothing beside an empty search
  - [x] Walking counts getting from where one leg ends to where the next begins (the owner said yes, 30 Dec): each job is measured as one trip, and the figures say so
  - [x] Right-click a point on a route or barrier to take it out. A small ruler along the bottom shows the scale (both asked for by the owner, 30 Dec)
  - [x] The message after adding a building has the way in. [x] Adding a building leaves the person in Traffic only until the building is let go
  - [x] The drawing holds still when a panel opens or the top bar gets a second row
  - [x] A bay is dragged out, named and copied without the big floor panel (`28c-bay-tool.js`); a click on its name opens its card again. [x] With its card open a bay can be dragged and its sides pulled. [x] Things in a bay go with it, and are copied with it (30 Dec; pinned things, doors and windows stay)
  - [x] Turn does not put a thing through a wall. [x] "Paint the body first" showed for no reason: the Menu's panels were wired to the shape editor too
  - [x] The sheet's headline says "Largest clear area". "3 to look at" brings the list into view. [x] So does the saved list
  - [x] A tool chest does not have to be against a wall. [x] The red hatching is explained under the mouse. [ ] A bay opens in the middle of the view
- [ ] e. True measurements and walls as lines, with old projects brought across. The groundwork is in (24-30 December 2026): marks and lettering follow the zoom, not the size of a square; `02b-walls.js` reads painted walls as lines and paints exactly the same squares back; `02c-true-size.js` has true boxes and gaps. Nothing uses the last two yet. The rest in steps, each fit to release:
  - [x] e0. A guard first: a project says which version it needs, and an older one says "Made with a newer version" and writes nothing
  - [x] e1. Things carry a true position beside their squares, saved but not used. The squares are always saved too
  - [x] e2. Every change of place goes through one function, `putAt()`
  - [x] e3. Drawn and picked at true size. Zones start at the true body and keep their depth
  - [x] e4. Checks and gaps go by true boxes, across walls too. `checkLayout(map, true)` is the whole-square answer, which the search uses until e6
  - **The owner chose gridless (30 December 2026).** The feel is a theme park builder from above: things snap by default, and holding a key, or an on-screen switch, places them anywhere at any angle. Snapping stays the default because it is what keeps a plan neat for people not used to software. Nobody has to know the key. Real sites are not all square, so angles are built in from the start, not added later
  - [ ] e5. Any position, any angle, for things. In this order, each fit to release:
    - **How (30 December 2026).** A thing keeps `r`, its nearest quarter turn, and its true place `m` gains `a`, a tilt in degrees from over -45 to 45 about the middle of its true box. `m.x, m.y` stay the corner of that box before the tilt, so all that is there for true places still holds. No `a` means no tilt, and everything runs as before
      - `getRots(t)[r]` stays the shape to draw: a tilted thing is drawn by turning the canvas about its middle
      - `02e-angles.js` has `tiltOf(it, p)` and `shapeOf(it, p)`: for a tilted thing a shape of its own, whose cells, access, danger, room and wall are the squares its turned outlines touch, from `x, y` (they can be below 0), kept per tilt and position. `cellsOf`, `takenUp`, `buildPBase` and `20b-whole-site.js` ask that in place of `getRots(...)[r]`
      - `takenUp` gives outlines (`polys`) in place of boxes for a tilted thing, and `meetIn` compares them inside each square. Gaps go outline to outline
      - The optimiser gets the tilted shape as an extra turn of its type, and the thing as pinned: it is left where it stands. What comes back for it is its own place, `m` and all
    - [x] e5a. A thing carries an angle beside its true position, through `putAt()` only. `mapKey` tells true places and angles apart; write `needs` and raise `UNDERSTANDS`. An untouched copy of the project is kept before its first change. A plan with nothing at an angle stays exactly as it is, to the pixel
    - [x] e5b. Overlaps, gaps, exclusion zones, room to work and "fits in here" work for turned boxes, across walls and doors too (`20b-whole-site.js`)
    - [x] e5c. Drawing, picking, box select, copy, groups, print and share at an angle
    - [x] e5d. By hand: a handle to turn it, Turn still a quarter turn, the angle typed in Details. Snaps to the grid, to walls and to other things, angled ones too: a bench pushed up to a crooked wall turns to match. Hold Alt, or the Snap switch, to place freely. Left for e7, when walls can be crooked: turning to match a wall.
    - [x] e5e. Testers, round 5 (30 December): supervisor, operations manager, lean specialist, neighbour. All four turned things with the round handle without being told of it. Fixed from it:
      - [x] A row: how many, the angle, the gap, and changed later (`22d-rows.js`). Several things turn together, by the handle or with Turn
      - [x] The angle shows in the bar. A distance can be typed and the thing moves to it (Measure, then Set). Arrow keys go 5 cm with Snap off
      - [x] The sheet: the heading typed is kept, car parks and routes are on it, no talk of jobs where there are none, the red hatching can be left off
      - [x] The check list opens the thing its message is about, by name. "Car" is in the list
      - Left, for e6: walking figures and the "too narrow" hatching go in half-metre steps (a gap of exactly 1 m at an angle is hatched)
      - Left, for e7 and e8: turning a bay or a building; a crooked boundary; a bay dragged to 7 × 8 m came out 7.5 × 8.5; adding a building switches to Traffic; a building's name is missing in Layout; clicking a bay offers nothing about the bay
      - Later: a front on vehicles, so nose-out can be shown; measurements kept on the floor and on the sheet; parking spaces counted; what a change is worth, said as something is moved; a one-page summary for a director; a cost for a change; walking shown even while something clashes; goods that come in at a door kept by it in searches; a person's standing spot with reach; a plain way to say "this is not a workplace" so a home plan is not called a rough draft
  - [x] e6. The hidden squares. Walking, "too narrow" and the search for better layouts work on fine squares nobody sees; an angled thing fills the ones it touches. The search suggests square-on places only, and leaves angled things where people put them
      - Built (30 Dec, `13b-fine-walking.js`): walking, reach, open floor and "too narrow" are measured on squares of about 10 cm (coarser on very large sites, to stay quick). A person is round, so 1 m is 1 m at any angle. The search itself still works on the grid; what its options show is measured finely, before and after alike
      - Walks are drawn as smooth lines round what is in the way (owner, 30 Dec), and the metres shown are the length of the line. Example figures came down 6 to 7% (workshop 538 to 503 m a shift, yard 694 to 653), so people's own plans will show less too: tell them at the push
  - [ ] e7. Walls as lines with a thickness between two points, at any angle, in place of filled squares: drag one, type its length, joins hold. Doors and windows belong to their wall and go with it. Try it on real saved projects first
    - [x] e7a. (30 Dec, `20c-wall-lines.js`, `28d-wall-tool.js`) Room or bay > Wall: drag it or click corner after corner, at any angle, 0.2 m thick unless told otherwise. Click to choose, then drag it or an end; type length, thickness or angle. Joined walls, doors and windows go with it. Checks and walking go by its outline; the squares under it are filled in from it and give the floor back
    - [x] e7b. (30 Dec) A painted wall becomes a line when it is clicked on the new screen, over the very same squares; a project nobody touches stays as it was. Pulled outward, the floor goes with it. This in place of turning all of them when a project is opened. Lengths are between the faces of the walls it joins. Left: try it on real saved projects; pulled inward, the strip outside stays floor
    - [x] e7d. Walls are not painted (asked for by the owner, 31 December, after a video of a painted lump coming apart into strips). They are drawn and changed by their corners, like a shape in a drawing program:
      - Click corner after corner, back to the first to close it. Room and Solid block (pillars) are dragged out as a box
      - With a wall chosen: its length, and the angle to each wall it meets, also where one ends part way along another (a T). A click on either types it. The + or a right click on the wall puts in a corner; a right click on a corner, or Remove corner, takes it out. Every corner of the walls joined to it can be pulled
      - The floor follows the walls of a closed room. Brushes stay for floor, keep clear and walkways
      - Walls painted in earlier versions open as they were. Straight ones become lines when clicked; a lump stays, and one click takes it away
    - [x] e7f. Walls have a button of their own (asked for by the owner, 31 December): wall, room, solid block, fence, barrier. A fence is a wall line that is seen through (`fence: true`; saved files with one say `needs: 6`). A barrier stays the traffic plan's own, and the button goes there, so that there is one of each. Left: a gate in the library for fences
    - [ ] e7h. Testers, round 7 (31 December): supervisor, operations manager, lean specialist, neighbour; all new to the app, all finished every job, all would use it again. The supervisor's list leads. "Confirmed" was seen again by us, the rest is as reported
      - Walls, first:
        - [x] A drawn 15 m wall says 14.8 m: it is measured between the faces, and nothing says so. Say inside or outside, let either be typed, and take a typed length while drawing (supervisor). Both are said and either can be typed; a number typed while drawing sets the length
        - [x] A room drawn on to another gets no floor, as the ring closes through part of a wall. Things in it are "outside the floor" (neighbour, confirmed)
        - [x] Dragging a wall out bends a room built on to it: walls in one line should go together (neighbour, confirmed)
        - [x] A fence a wall is dragged over is hidden and joined to it without a word (neighbour). It is said, with one click to take it away
        - [x] Red "too narrow" hatching beside slanted walls, outside the room too (supervisor and lean specialist, confirmed)
        - [x] Columns: Copy, and the tool ready for the next one (supervisor)
        - [x] Deselect is cut off in the wall bar at 1366 wide (supervisor, confirmed)
        - [x] Walls that are joined come apart (the owner, 31 December): choose the wall, click the corner, Detach. Or hold Ctrl and drag it or its end. Only the chosen one moves
        - [ ] Beside a slanted wall on floor that was there, white steps of half squares show outside it
      - What is handed to others:
        - [x] Bays are missing from "Inside" pages (operations manager, confirmed)
        - [x] A yard fenced at 80 x 50 m prints as 78 x 49 m (confirmed)
        - [x] Cut-off names on the floor and in print; "5S layout", "ROUGH DRAFT" and "floor used 0%" on a yard sheet; fences are not in the key. Names go on two lines or a little smaller first; a long single word on a small thing is still cut
      - Getting about:
        - [x] Escape, right after closing a bay's name with Enter, leaves the building without a word (operations manager)
        - [x] Tools and panel change when going between Layout and Traffic, and adding a building goes to Traffic (supervisor and operations manager). Adding a building stays in Layout, and the Things list comes back. Going into a building from Traffic still has the traffic tools
        - [x] A double click on a building with Walkway in hand paints its roof (operations manager)
      - Warnings and figures:
        - [x] A route that starts at a marked way in "runs off the floor"; "runs into a wall" does not say where; what is said differs after a reload. It says how far along, or which door is too narrow. The note in the bar is now the same in Layout and Traffic
        - [x] One thing clipped by a wall takes away the whole walking figure and every line (lean specialist). Walks stay on the screen, said to be rough; sheets and comparisons still leave them out
        - [x] Save current: ask for a name; Enter saves a second copy. No way from "Jobs measured 0/0" to adding a job
        - [x] Sizes are said to be rounded up, but are drawn and kept true
      - Wished for: two buildings that touch made one; an overhead crane with its travel; a place where work waits; walking and trolley moves told apart; a short pack for owners; a turning circle
      - **Quick menus.** Expected while working: Copy on a column (supervisor), Join on two buildings that touch (operations manager). Nothing else. Asked: all four find Turn, Copy, Take away right for a thing. All four would use or like one on walls, with length, a corner or a door, and Take away; a route wants width or direction and one-way or two-way. Four buttons at most, and never over the corners: two testers saw it cover floor they were using
    - [x] e7i. **A building as a file (owner, 31 December).** Built in `28i-building-files.js`, checks in tests/building_files.py. The file is an ordinary project with that one building on a small site, so it opens by itself and in older versions too. Save as a file: on a chosen building, and in the Menu while inside one. Bring in: Bay or building, Building from a file. It is held, put down with a click, and one Undo takes it away. It takes a building out of any project file, or a single floor as a building. In place of a building that is there: a copy of the project is kept first, as a saved layout does not hold what is inside
      - [ ] Left: try it on a phone; compare the two builds side by side (with options A and B, e7e); exclusion zones reaching through a door are worked out again but have no check of their own for a building brought in
    - [x] e7j. **Favourites: sets of things and whole bays (owner, 31 December).** Built in `27g-favourites.js`, checks in tests/favourites.py. Save to favourites is with the buttons for what is chosen, in the right-click menu and on a bay's card. They are first in the Things list. They work on floors with squares of any size (owner's idea: a shape drawn in finer squares is rounded up, and what is right of it or below it is shoved over by as much, so nothing comes to overlap), and go to another computer in a file (Menu, Open a project file reads it)
      - [ ] Left: jobs inside a set (kept when all their stops are in it?); a door in a set does not find a wall by itself; "Bring the other copies up to date" (e7e); try it on a phone
    - [x] e7k. **The pop-up menus as symbols (owner, 31 December).** What is chosen has a half circle of symbols beside it, each with its name and what it does on hover; a bay's card has its name and size with a row of symbols under them. With no pointer to hover with they show their words. For the next testers: can people who are not confident with software tell what the symbols are?
    - [ ] e7l. **Round 8 of the testers (31 December): supervisor, lean specialist, operations manager, older neighbour.** All did their main jobs, with some workarounds; copying a set-up bay and taking it to another project were what three of them liked most.
      - [x] Set angle on a bay did nothing when its button was pressed, only with Enter (supervisor, lean). Turning a bay left things near its edge behind (lean). Taking a bay away now says "bay", that what stands in it stays, and offers Undo (neighbour).
      - Expected while working, worst first:
        - [x] A saved bay dropped on a floor too small for it, or near a wall, put things in the wall and outside (supervisor, lean). It goes to the nearest place within 3 m that takes all of it, or says there is none, with Undo. Alt puts it exactly where it is let go.
        - [x] A locked bay that is dragged did nothing and said nothing (neighbour). It says it is locked, with a button that unlocks it. Locked buildings do the same, and in Traffic every locked zone.
        - [x] A new project never asked for a name: two called "Untitled work area" (supervisor, operations manager). New floor from measurements asks, and it can be left empty. Not yet when starting by drawing.
        - [x] Two round arrows beside a thing looked alike: the Turn button and the handle to drag (all four, when asked). The handle is a knob on a stem now, as on a bay.
        - Turn is a quarter on things and 15 degrees on a bay (lean).
        - [x] Done on a new bay's card left Edit site on (supervisor).
        - Red stripes and orange warnings say nothing on the drawing about what they mean; shelving standing free in a bay is noise (supervisor, neighbour).
        - A building cannot be kept with the star, only saved as a file, and has no Replace (operations manager).
        - With Sign still on, dragging an area adds a sign (operations manager).
        - [x] At 1366 and 1280 wide the bottom bar squashed the size of what is chosen, and its last button went behind the X.
        - Numbered circles print on the shared drawing, with no switch for them (operations manager).
        - A bay's size cannot be typed, and the gap between bays is not shown while one is dragged (lean).
        - [x] Found by the checks: the floor jumped as a note about a door "waiting under Put aside" came and went while the door was in the hand.
        - Smaller: several things turn as one, not each where it stands; a copy landed outside its bay; messages cover the project's name or the Things list; two things both cut to "Tool…"; "Area deleted" for a building.
      - The symbols, asked afterwards: bin, turn and copy were understood without words. The bay's row was not: the plus, and for some the angle and star. The row symbol for several things was unclear to both who saw it. Three pressed the round buttons without hovering first; the fourth hovered only because the instructions said the mouse can be moved. All four would have words showing on the bay's row, or on everything. Done: the bay's row has its words, and the row symbol is three things standing in a line.
      - Ideas only: space bays evenly by a typed gap; bring all copies of a bay up to date; two plans side by side; one PDF to send.
    - [x] e7m. **Sharing one thing between people (owner, 31 December).** Anything in the favourites (a thing, a set, a bay, a whole building) can be copied as text or downloaded as a .json file, and one button, Add from a file, takes any of them back in, from a file or pasted text, and puts it in the list.
      - The file says what it is. Things, sets and bays go as a favourites file with one in it, and a building as the ordinary project file it already is, so versions already in use read both.
      - What comes in is checked before it is kept: the right app, a size limit, sizes and positions that make sense, only the fields the app knows, and a trial that it can really be put down. If not, nothing is added and it says why in plain words.
      - A building can be kept with the star (operations manager, round 8).
      - Found on the way: colours and ids in any project file went into the page as they were, so a file made to do harm could run code. They are cleaned on opening now (`opened_files_run_no_code`).
      - Not in this step: a link that carries one thing, a shared library for a whole business, dropping a file straight onto the page, and sharing what is chosen on the floor without making it a favourite first.
    - [ ] e7n. **Round 9 of the testers (31 December): sending things to each other.** Four new people, each with a second computer standing in for someone else. All four sent something across and it arrived whole, and all four took in what they were sent. The words after Copy, on what the other person does, were liked by all who met them. The cut-off message was understood at once.
      - *Expected while working, most weight first:*
        - [x] Share, top right, could not send anything but a picture of the whole plan. All four went there first. It should ask what is being sent: what is chosen, a bay or a building, then the whole plan, then a picture or print.
        - [x] No Send on a bay's card. The way there was Edit site, the star, then a small arrow with no words (supervisor, lean, neighbour).
        - [x] Free-standing shelving and cabinets were an error, on a bay that has just arrived from someone else too (supervisor, in rounds 8 and 9). A quiet note, and only for things that need it, such as tall racking.
        - [x] A building was a solid block from the yard and on the printed sheet (supervisor, operations manager). View, What is inside does it, but is off and nobody found it. Show it faintly from the start, with the switch to turn it off. On the sheet it has to be a choice of its own: View switches never change what is printed.
        - [x] Going into a building left Edit site on (supervisor, operations manager).
        - [x] "Workshop is locked" read as if they had done it (supervisor, operations manager). A small padlock that shows before the drag, and the button to unlock near the hand.
        - [x] "Add from a file" for a message (operations manager, neighbour, lean). Call it Add something sent to you.
        - [x] A favourite's name was lost once it is on the floor: "Good solid bench" was "Workbench", "Std bay A v1 (Plant A)" was "Std bay A" (neighbour, lean).
        - [ ] Left from these: the whole plan goes only as a file, not as text, and the traffic sheet shows buildings from outside (it has its own pages for insides). Bays show no padlock, only the message.
        - [ ] Things can hang over a bay's line with nothing said, and Row can push them out of it (lean).
        - [ ] No gap shown while a bay is dragged, and a copy goes hard against the first (lean, in rounds 8 and 9).
        - [ ] Small: a bench turned most of the way round says -150 degrees; the X on the measuring bar leaves Measure on; round buttons land far from the thing; the hint is cut off at 1280 wide with Safety open; names cut short on small things ("Pi...", "Tool..."); red stripes still unexplained; bringing in a building does not say its name or size; the drawing jumps when the top bar grows to two rows.
      - *Said because they were asked:*
        - Comparing two bays (the supervisor's first complaint): the biggest machine that fits with about 1 m to walk round it, whether it can drive in and out, clear floor, and how far it is from the job to the bench and tools.
        - Locking is right, as apprentices drag anything.
        - Before something is added, show its name, picture, size and what is in it, in the same window with no extra click. Nice to have.
        - Boss's sheet: insides drawn on the site page, a page for each building as an extra (operations manager).
        - Lean: version, who and when on a shared bay; what changed between two versions; repeat a bay so many times with a set gap; update the other copies.
    - [ ] e7o. **Compare two bays (supervisor's first complaint in round 9; planned 31 December, not built).** Two idea agents, one with fresh eyes and one that read the code, agreed on nearly all of it. Figures, line by line, each one shown on the drawing. No score and no winner.
      - **Start:** Compare on the bay's card (its own button on the first level, so it is found). "Compare Bay 1 with": each other bay on this floor, and this bay as it was in a saved layout. A favourite is not offered, as it has no walls, door or neighbours: "Drag it onto the floor first, then compare".
      - **Screen:** a panel at the side with two columns headed by the bays' names, and the floor still in view. Pointing at or pressing a line draws what it means on both bays: the machine, the way in, the clear floor, the walk. The figures follow when something is moved.
      - **A machine in mind:** at the top, "Is there a machine you need to fit?": pick one that is on the plan, type a length and width, or leave it. The one picked is never in its own way.
      - **Lines:**
        - Machine that fits, with 1 m to walk round it (the 1 m can be changed). With none in mind: "Up to about 6.2 x 3.8 m", rounded down. With one: "Fits", "Fits turned" or "0.4 m too long", and the name of what is in the way, so that it can be dragged aside.
        - Straight way in: "4.1 m wide, from the roller door", or "No straight way in found". Never "can't get in": turning is not tried, and drivers manage more than a straight line.
        - Clear floor, in m2, of the whole bay.
        - Walk from the machine to the nearest bench, and to the nearest tools, by name, round what is in the way. Those just outside the bay count.
        - What reaches in from outside, such as a neighbour's exclusion zone. Left out when there is nothing.
      - Differences are in words ("1.3 m shorter"), and "about the same" under 0.2 m. At the foot: "Worked out from the drawing. Height, turning and ground are not checked."
      - **Geometry:** true outlines in metres, on a fine mesh (0.1 m) along the bay's own sides, so a turned bay works too. The machine stands square to the bay, either way round. It keeps out of things, walls, routes, exclusion zones and the working space of benches. The 1 m keeps out of things, walls, exclusion zones and vehicle routes, but may share a bench's working space.
      - To settle with the owner: may the 1 m go over the bay's painted line where the floor beyond is clear? Taken as yes, since people walk over a line, but the machine itself stays inside.
      - **Do not reuse** `openSpace` or `space.zones`: they go by painted squares. The largest clear area in Figures can therefore differ from this, so the two need different names. `largestRect` makes the outside area as big as it can, not the machine's. `VEHICLES` holds widths of routes, not sizes of machines.
      - **Look at first:** how a door shows in a wall line; older painted walls with no line; L-shaped things (`polysMeet` takes only shapes with no inward corner); zones that reach in from another floor, which may only be known as squares; room for the panel at 1280 wide.
      - Built so far, 1 January: steps 1 to 3 (`28k-bay-measure.js`, `28l-compare.js`, tests/compare.py). For the biggest machine, when no way in is as wide as it, the widest one is said. A machine that would fit once something is moved says what to move. The sheet has both bays with what is round them, the lines, and the reason, which is kept only while the page is open. Next: testers. Not looked at yet: a sheet for a saved layout on other squares, a phone, bays with a crooked outline that were painted, and a zone from another floor by name.
      - **In steps:** (1) the measuring, with checks on bays worked out by hand; (2) Compare on the card, the panel and the drawing of each line; (3) a sheet for the boss: both bays at one scale, the lines, and a box for "Which would you use, and why?" in the supervisor's own words; (4) testers, a supervisor among them.
      - Not in it: turning paths, height, cranes, any angle inside the bay, more than two bays, bays in other buildings or projects, trips a day, example machines by name.
    - [ ] e7p. **Round 10 (1 January, five testers: supervisor, operations manager, lean specialist, neighbour of 74, a phone).** All five finished what they came for. Expected while working, and what became of it:
      - Compare gave wrong answers (supervisor, lean). Now both bays treat parked vehicles as the job; a long one goes in by an end; walks start from the one parked and end where a person stands; how far it is from the door is a line.
      - A review of the code then found eleven faults in Compare, some of them a wrong yes: a door narrower than the machine, a no-go area on the site, a door into a closed room, a bench behind a wall, "fits if you move the bin" when it would not. All fixed, each with a check. On very big floors it now says how rough its figures are.
      - Being built on 1 January, each by its own builder: bays (gap shown, typed size, gap of a copy, drawn a square too big); gates and Find; strips and small screens (Things on a phone, the jumbled measuring strip, Go in on a building's bar); the before-and-after sheet (its big headline argued against the person, names of the two sides, fence area) and storeys ("+" added a floor with no undo, and it could not be removed).
      - Not taken up yet: a thing turns about its corner and seems to slide (neighbour); a bench does not turn itself to a side wall as shelves do; buttons on the small bar change places; Fit leaves a big margin; "share the trips over all 3" when each bay has its own on purpose; red stripes in half-metre slots beside a cabinet where nobody walks; clicking inside a bay in Layout chooses nothing; the example with a yard is only in the menu; a label cut at the plan's edge on a phone.
      - Ideas given because they were asked: a walk from the way in through my own job, in Compare; room left on every side of the ute; "replace my bay with this one" when one is sent; two versions of a standard bay without using up a bay.
      - The phone was tried with a mouse: the kit cannot tap. Fingers are still untried.
    - [ ] e7g. **Smooth walkways (planned 1 January from two idea agents, who chose the same shape apart).** A walkway is a line of points with a true width in metres: straight runs with rounded corners (arcs), not a free curve, which bulges and cannot be painted or measured. It is drawn and changed like a wall, and replaces the brush for walkways.
      - Drawn point by point, with a ghost of the full width. Points are pulled; a faint one midway along each run adds one; right click or Remove point takes one away. Width on the small bar. Corners round themselves, as gently as there is room for; each can be made sharp.
      - The radius is at least half the width, so the inner side never folds, and gets smaller where runs are short. At a door the path lies in the middle of it, square to the wall.
      - An end let go on another path joins it. Paths that cross are one surface. Nothing is moved or blocked: what stands on one is said, with how much width is left.
      - Kept as `grid.paths`, `{ id, pts, w, sharp }` in metres, as wall lines are. The squares under it are still laid as walkway (those with their middle in it), with what was there kept, so that walking and the older checks go on working. Files with one say `needs: 7`.
      - Painted walkways stay as they are. Later one can be clicked to become a path; then the brush for walkways goes.
      - Steps 1 to 3 are built (1 January): (1) the data, drawing, points, width; (2) rounded corners; (3) true outlines in the checks, walking and Compare. It is under Paint floor, Draw a walkway, which may not be where a newcomer looks: watch it at the next try-out. Still by squares: the search, walkway m² in the panel, traffic's own checks. The Traffic view's Walkway tool still paints. (4) joins, doors and gates, from yard into building are built too (1 January 2027, `20f-path-joins.js`, `20g-path-doors.js`). Left from 4: a walkway dragged whole lets go of its door; while a door is dragged its walkway follows only on letting go; undoing an older step on the site after moving a door from inside may leave the yard's walkway behind (from reading the code, to be tried); fingers not tried. Not built: (5) painted ones turned into paths.
      - Take care: `floorUnder` has to see beneath walls and paths; saved layouts, resizing and reshaping the site name `lines` and need `paths` beside it; the rubber on a path has to take the path; a slanted 1 m path on squares may read as too narrow to the search.
    - [ ] e7c. Left: Measure and gaps go by the squares of a slanted wall, not its face; a bench turns to match a crooked wall when dragged up to it; routes and what a driver can see stop at its squares; copy and paste of a wall; on a phone, a wall is not tried yet
    - [x] e7d. (Built 30 Dec, `28e-guides.js`; a bench now turns to match a crooked wall too. Left: try it on a phone; several things together do not snap to one) **Guide lines (owner, 30 December):** a compass-like tool. Draw a line, starting from a thing's corner, side or middle if wanted, so that its angle is counted from that thing. From its far end draw the next at any angle to the first, and so on. Things then snap to the lines and turn to match them
      - Length and angle show while drawing and can be typed. The angle is from the line or side it starts on ("30° from the bench"), not from the page
      - Drawn thin and dashed, plainly not a wall: nothing is blocked, measured or walked round because of one. A View switch hides them, and they are left off the printed sheet unless ticked
      - A thing dragged near one lines its side up with it and slides along it. Alt lets go, as everywhere. The same snapping turns a bench to match a crooked wall (e7c), so build the two together
      - Reuses the wall tool's drawing, ends and typing (`28d-wall-tool.js`). To settle when building: a line started from a thing stays where it is if that thing moves, unless testers expect otherwise
  - [ ] When the computer is very busy, a search sometimes ends with the goods areas still 10 m or more from the door (about 1 in 5, before e6 too; check `tryouts_goods_near_a_door`). Give that pull a turn at the end of the search, however little time it had
  - [x] e7e. Testers, round 6 (31 December): supervisor, operations manager, lean specialist, neighbour. All finished what they set out to do and would use it again. The supervisor's list leads
    - Fixed (checks in tests/round6.py):
      - [x] Supervisor: a wall that moves leaves what stood against it. Offer to bring those things along
      - [x] Supervisor: guide lines are hard to find under Room or bay. A button of their own on the left
      - [x] Supervisor: a whole wall should drag, crooked or not
      - [x] Supervisor, neighbour: a bench goes along a wall, not end-on. Shelves put their back to a straight wall as they do to a crooked one
      - [x] Supervisor: a door in a crooked wall is used from inside. Floor left outside a wall that was pulled in is not floor
      - [x] Supervisor: Escape does not shut the Things list
      - [x] Neighbour, lean: a click anywhere in a bay chooses it, not only on its name. A long name stays in its bay
      - [x] Lean: boxing whole bays and dragging takes the bays along
      - [x] Lean: the walking distance still shows when the only thing wrong is something not against its wall
      - [x] Operations: a site can be saved as a layout when everything is inside its buildings
      - [x] Operations: a building put down on a route is said as that, not as a door too narrow
      - [x] Operations: a building can be named from Traffic; what it would stand on is not cut short
      - [x] Neighbour: "353.99 degrees" beside a bench; Deselect hidden behind Snap; the wall stays outlined when something else is chosen
    - Later:
      - [ ] Operations: options A and B of a whole site beside each other, with what each upsets; what is inside the buildings kept with a saved site
      - [ ] Operations: the distance between buildings, and how it changes while one is moved. "Move 15 m towards"
      - [ ] Operations: a zone or sign that belongs to a building's door is pointed out when the building goes
      - [ ] Operations: a one-page sheet for a director; Share starts with fewer pages than 13
      - [ ] Operations: Layout says everything fits while Traffic has 2 to look at. The lone Take away button beside a building
      - [ ] Lean: change the kit of one bay and give it to the others the same. "Was 320 m, now 92 m" while dragging
      - [ ] Lean: parking with painted lines, at an angle
      - [ ] Lean: with Jobs open, two things in a bay both say "1"
      - [ ] Supervisor: type "2 m in" for a whole wall. A new thing is not put where nobody can reach it
      - [ ] Neighbour: words under Undo and Redo. A mower, bicycles
      - [x] With Snap off, bays boxed with their things moved by whole squares while the things moved exactly. They go together now (e8b)
  - [ ] e8. Buildings, rooms and bays of any shape and angle. Storeys follow the building's outline
    - **How it is built (31 December), in parts, each one usable:**
      - [x] e8a. (31 December) A building or solid obstacle has a turn about its middle (`turn`, degrees, beside x, y, w, h). Its inside keeps its own square grid, which turns with it, so nothing inside changes. Going in turns the picture square. What reaches through a doorway is worked out in the frame of the floor that is open. Old files have no `turn` and stay as they were
      - [x] e8b. (31 December; boxes, other shapes are e8d) Bays: a box with a turn of its own; the squares it covers are worked out from it, as with walls, so the search and the checks go on as before. Painted bays stay until they are pulled or turned
      - [x] e8c. (31 December) The other areas on a site (parking, loading, zones) turn the same way, by a round handle, Turn, R or typing the angle. What a driver can see is worked out along the loading area's own sides
      - [x] e8c2. **Edit site** (asked for by the owner, 31 December): picking up a building through its own button feels clunky. One edit mode for everything big, new screen only
        - A tool on the strip, in Layout and in Traffic. While it is on the floor has a frame and the bar along the bottom says so, with Done. Esc lets go, then ends it. Another tool only pauses it: back at Choose it goes on
        - Any building, solid obstacle, zone or bay is taken hold of straight away: no choosing first. Drag moves it, the round handle turns it, corners pull it bigger or smaller. Things and routes can't be picked up by accident while it is on
        - Letting go puts it down, one Undo for each. A building still says what it now stands on and which routes no longer reach it
        - A new site opens in it, so that people shape buildings, yards and zones freely (the owner, 31 December). The first object put on the floor locks it, said once; Edit site gets it back. A plan that already has objects opens locked
        - Corners pull zones, obstacles, bays and buildings. One with an inside takes its walls along (e8d)
        - Outside the mode buildings and zones are locked. Clicking one still chooses it, and Move or turn opens the mode with it chosen
        - It takes the place of picking a building up, moving the pointer and clicking to put it down
      - [x] e8c3. **Where there is still room** (asked for by the owner, 31 December): the space every object needs lies faintly on the floor of the layout, always on, one flat tint. Stronger while something is carried, full colour for what is chosen. White floor is free. A switch in View
      - [ ] e8d. L and T shapes, in parts:
        - [x] Buildings and solid obstacles nobody has been in yet (31 December): in Edit site, Add a piece and Cut a piece, each a box drawn by hand. Turning, pulling, doors in the notch, the walls inside, storeys above, and what reaches through a door all go by the true shape. Saved as `cut`; such a file needs this version
        - [x] A building with an inside (31 December): pieces added, cut out or pulled, in Layout or Traffic, with the walls, doors and windows of every storey following. What is inside keeps its place on the site, in saved layouts too. A door slides with its wall and is marked when no wall is long enough, never deleted. Undo puts the inside back with it
        - [ ] Bays in an L or a T
        - [ ] Points moved by hand, for odd shapes
    - **Three kinds of thing drawn, for everything (owner, 30 December):** a line with a thickness (walls, barriers, routes, walkways), an outline round an area (buildings, bays, zones, keep-clear floor), and a thing put down. Painted squares become outlines when a project is opened, after a copy is kept
    - From the builder games: a building carries its own grid, turned with it, so what is put inside snaps square to its walls whatever angle it is at. A room is dragged as a box, and more boxes are added to or cut from it to make an L or a T. An outline's points can be moved, added and taken out. A finished building or bay can be kept and put down again
    - Later, if people miss it: curves for routes and walkways, and a brush for rough areas
    - **From the look at builder games (30 December; Planet Coaster 2, Planet Zoo, Two Point Hospital, The Sims 4, Cities: Skylines 2 and others):**
      - Drag a box for a building, with metres shown. Odd shapes: click the corners, and the first again to close it
      - Pull a side and the walls beside it follow. An L is a box added or cut out
      - Doors slide along their wall and move with it. If the wall gets too short for one, it goes red and says so. It is never deleted
      - A building is not moved by dragging it. Click it, choose Move, a see-through copy follows the mouse, click puts it down, Esc puts it back. In Two Point there is no Move button and people get stuck: ours is a button with that word
      - Snap points show as dots on corners, ends and middles
      - Say exactly where something is wrong. One wrong thing never stops work elsewhere (a main complaint about Two Point)
      - Never shift finished paths or walls by itself, and show a join before it is made (the main complaint about Planet Coaster 2)
      - Everything snaps by the same rules: people are confused when some things keep to the grid and others do not
      - Not for us: rows of snap settings, round menus, functions that only a held key gives, joining areas by itself
    - (Moving built 30 Dec, `28f-move-building.js`. Left: turning one, which needs the outlines; places by less than a square of the site; try it on a phone; bays the same way) Pick up and put down a whole building (owner, 30 December): it moves and turns with its walls, doors, storeys, bays and everything inside. It takes something deliberate, such as choosing Move building first, so that an ordinary drag never shifts one by accident. Undo is one press. Routes outside that went to its doors are pointed out, not dragged along
  - [ ] e9. Bring a site in: trace over a site plan or fire plan with a known length for scale, then building outlines from OpenStreetMap as an extra that needs the internet (credit shown, address sent only when asked). Outlines can be missing or metres out: a starting point, corrected against a measured wall
- [ ] f. Traffic, sharing and small screens in the new frame. Better layouts, jobs and walking figures to one side. Then the old screen goes

**Feature ideas for after that**
- [ ] Gaps and warnings count walkways and vehicle routes
- [ ] Keep clear: a distance set on a thing, off until chosen, that goes with it. "1.1 m to forklift route, wants 1.5", one amber mark, "That's fine" ends it. Warn, never stop anyone
- [ ] Marked areas and the tape measure from today's app carried over
- [ ] Step numbers on arrows, forklift turning room, heights

**Where they differed, and what was decided**
- Buttons for the chosen thing: the designer wants them in a fixed bar along the bottom, the supervisor beside the thing. Both: name, sizes, door and route kinds go in a fixed 60 px bar along the bottom, in place of the right-hand panel; only Turn, Copy and Take away stay beside the thing, never over it or its neighbours, and away while dragging
- Dropping on a roof: warn, do not refuse
- The list of things does not close by itself
- Zoomed out: hide figures and buttons, keep the names of buildings, rooms and big things

#### Step 2: what the trial of true measurements found (24 December 2026)
Run on copies in memory of the three examples; nothing in the app changed.

- **Old projects survive.** Each square was cut into 25 smaller ones (0.5 m to 0.1 m). 120 random messy layouts with 2,359 problems between them gave the same problems before and after. Side by side the drawing is the same but for lettering and line widths, which follow the size of a square now and must stop doing so
- **Painted walls can be read back as straight walls.** 372 painted squares in the three examples became 18 walls, and those paint exactly the same squares again. So a wall can become a thing with ends and a length without redrawing old projects
- **True sizes matter.** Five 3.2 m benches fit along 16 m; on 0.5 m squares the app says four
- **Fine squares everywhere is not the answer.** At 0.1 m the floor picture takes 40 ms to rebuild at 30 × 20 m and 326 ms at 100 × 60 m, against 3 and 19 now. Judging a layout takes 6 to 23 times as long, so the search for better layouts would crawl. Saved files grow 8 to 17 times

**So:** metres become the truth for things and walls. Squares are worked out from them when needed: fine enough for checking what is near, coarse for walkways, walking and the search. The visible grid is a guide to catch on.

Not tried yet: moving a wall by hand, walls at an angle, real saved projects (only the examples), and the traffic plan. The first belongs in the mock-ups. Real files are wanted before step 5 is built.

#### Step 3: what the research found (24 December 2026)
Looked at: SmartDraw, Visio, SketchUp, RoomSketcher, Floorplanner, Planner 5D, magicplan, visTABLE, RapidPlan, IKEA's kitchen planner, The Sims 4, and warehouse tools in general.

**How far to trust it.** The review sites and the game's forum refuse automatic reading, so complaints come from search summaries, not from reading the reviews. No independent review at all turned up for visTABLE, RapidPlan or the warehouse tools. What the makers' own help pages say was read directly for Floorplanner, Visio and RapidPlan. Nothing was found on how people feel about walls and snapping. Mock-ups will have to tell us that.

**Habits to copy**
1. A room is started by dragging out a rectangle, with walls included, not one wall at a time (Floorplanner, Visio, The Sims 4)
2. A room or wall is changed by taking hold of it and pulling, after it is built and with things in it (The Sims 4, Visio)
3. A wall's size is typed straight into the measurement shown on it (Floorplanner, Visio, RoomSketcher)
4. When a length is typed, the person can see which end will move (RoomSketcher shows arrows)
5. A door is dragged to a wall, turns to suit, takes the wall's thickness and moves with the wall (Visio, Floorplanner). Ours turns and catches, but does not move with the wall
6. A whole room is picked up, turned or copied (The Sims 4)
7. A picture of a plan is brought to scale by clicking both ends of something known and typing its length (Floorplanner). Ours does this already
8. Tools on the left and the chosen thing's details on the right; panels can be pinned, closed or floated (RapidPlan)
9. The buttons for a thing appear beside it (Floorplanner)
10. People who only need to look can open a plan without the program (visTABLE)

**Complaints to avoid**
1. Things that will not turn, or get stuck in a corner (IKEA, two people, about 2015)
2. Slow or freezing (IKEA; SketchUp on big drawings)
3. Easy at first, then steep as soon as it is more than simple (Visio, SmartDraw)
4. Clumsy ways of getting about the drawing (SketchUp); an unsteady zoom (SmartDraw, one person)
5. Work held back at the end, by payment or a sign-in (SmartDraw, RoomSketcher, IKEA)
6. Walls held to whole squares when a half is wanted, and jumping while drawn (The Sims 4, several posts)
7. Too few things to choose from, and no way to make your own (Planner 5D, SmartDraw)
8. A length that does not say whether it is inside, outside or to the middle of the wall (a Houzz Pro help page has to explain it)

Only 3, 5 and 6 were seen in two places or more. The rest are single reports.

**Round 2, the same day: app store reviews.** 5,074 public reviews of eight planning apps (Planner 5D, magicplan, SketchUp, DrawPlan, Draft Paper, 4Plan, IKEA Home smart, Home Planner), 3,477 of them under five stars. Counted by the words used, so the numbers are rough, and a sample of about 100 was read. IKEA Home smart turned out to be about lights, so leave it out. These are mostly tablet and phone users planning homes. Leaving money aside (about 1,300 of them), what they complain about:

| Complaint | Reviews |
|---|---|
| Hard to learn, confusing | about 320 |
| Crashing, freezing, slow | about 265 |
| Exact sizes: cannot type one, or cannot find where | about 235, though some of these are praise |
| Doors and windows | about 95 |
| Work lost, or not saved | about 90 |
| Moving, picking or turning things | about 80 |
| Snapping: missing, or cannot be turned off | about 70 |
| Walls: moving, joining, lengths | about 70 |

What the wall and measuring complaints say, and so what ours must do:
1. Changing one wall changes the length of another, round and round. **Only what was pulled may move, and what else will move is shown first**
2. Sizes can only be dragged, not typed, or nobody can find where. **Type on the measurement itself**
3. Snapping that cannot be turned off, or that jumps to odd angles. **Easy to see, easy to switch off for a moment**
4. Being accurate means zooming right in. **Typed sizes and gaps work at any zoom**
5. Two sides of a wall have different lengths, and the program will not say which it means. **Always the inside, and say so**
6. Hard to pick one thing out when another is close by. **Generous edges to grab, and the thing under the pointer lights up**
7. Undo that takes back more than one step, or wipes the drawing. **One action, one step, always**
8. Moving one thing upsets others. **Never move what was not touched**

Still missing: factory and warehouse planners, and traffic plan programs. The owner may save some pages by hand.

**Three Reddit threads about laying out factories and warehouses** (saved by the owner, read 24 December 2026; about 40 comments, two of them in different threads by a company offering its own planner, so a small sample):
- The two people asking for a simple tool want what we are building: benches, toolboxes, machines and shelves in a tight space; not CAD; cheap or free; true sizes; **arrows for how work flows**; and **colleagues making their own versions**
- What they use today: shapes in Excel, with cells made square as a scale; draw.io; paper first. Nobody named one easy tool that does it all
- Engineers stay with AutoCAD for flat plans because it is quick, and most things end as a flat PDF. So 3D can wait, and a good PDF matters
- One engineer lists what a plan needs: machine outlines, aisles, clearances, services, flow arrows
- visTABLE, the nearest paid program, is 249 euros for one person and had no reviews on G2

For us: arrows drawn straight onto the floor, and "make my own version" of someone's plan, both easy to find.

**Six more pages saved by the owner** (read 24 December 2026): the first 25 or so reviews each of SmartDraw, RoomSketcher and Visio on Capterra, two threads about building in The Sims 4, and RoomSketcher's help on wall lengths. The review pages show the most helpful first, so mostly praise, and many answers were cut short when printed.
- **"It can't be done" has to show what is in the way and how to fix it.** One Sims player was told why some stairs would not move, took the walls away, and still could not move them. The mock-ups' own message ("a door, a corner or another wall is in the way") is as vague as that. The real one lights up the very thing
- **RoomSketcher's help tells people to think ahead,** because changing one wall can change those joined to it, and to check the layout afterwards. Ours shows what will move instead
- **A tool for a whole room is not enough.** Some Sims players always draw wall by wall and find the room tool hard. Offer a single wall as well. The mock-ups lack it
- **Joining by itself needs an off switch** (Visio and The Sims 4 both)
- Building first and choosing the place later is loved: a whole building, or several rooms, picked up and moved or copied
- Seeing the floor below while placing stairs; hiding roofs; **no bouncing or shaking when the view changes level,** which made people feel sick
- Tracing over a PDF or picture of a plan with a known size is praised as a big time saver. Ours has the picture part
- Files got lost or written over: a teacher's students could change each other's, and one team overwrote old projects because it saved by itself. "My own version" must be plain, and never touch the first
- A safety manager uses SmartDraw for evacuation plans. One buyer making a house plan gave it one star

Not found: anything from people using traffic plan programs. Rely on the Australian guidance already gathered.

**ParcelPlanner** (https://parcelplanner.app, found by the owner; tried by hand on 24 December 2026). A free planner in the browser for a warehouse game. The nearest thing to ours seen so far: a list on the left, the floor in the middle, a panel on the right, both sides folding away. Worth taking, ideas only, not its code:
- [ ] **Runs that join themselves.** Dragging lays a line of conveyor. Start a second line from the middle of it and the junction makes itself. For us: walkways, vehicle routes, conveyors, racking rows, and walls that meet
- [ ] **What is wrong is counted quietly at the bottom** ("Exits leading nowhere: 2") and marked on the plan. A click is meant to show each one. Fits the safety strip and "won't fit"
- [ ] **A note left on a spot,** read by pointing at it, and it travels with a shared plan
- [ ] **Reserve an area** by drawing a box over empty floor
- [ ] **Replace with…** in the right-click menu: swap a thing for another without placing it again
- [ ] **With nothing selected, the side panel lists what is on the plan** and how many; with something selected, that thing
- [ ] **A share link that opens the plan,** with no file to send. Theirs uses a server; ours would have to fit in the link itself or stay a file
- [ ] **Touch rules:** one finger moves the plan, tap places, hold then drag draws a box or a line, long press opens the menu. Ours draws a box with one finger, which leaves no way to move about
- [ ] Press play and watch things move along the routes. An experiment for later

Not to copy: small grey lettering on black, a long list of controls to learn, tools shown only as icons, and a shared plan that replaces your own as soon as you change it.

**Kjøller Floor Planner** (https://kjoller.com/tools/floorplanner/app.asp, found by the owner; tried by hand on 24 December 2026). A free planner for homes, in the browser. The best example so far of drawing the building itself. Worth taking, ideas only:
- [ ] **Drag a box and it is a room,** walls and all, with its inside length on every side and its area in the middle
- [ ] **Pull a wall and only that side moves.** The door in it goes along, and one undo puts it back
- [ ] **A door shows its distance to both ends of the wall** while it is selected. Common widths are one click, or type one
- [ ] **One line of help at the top of the floor** that changes with the tool in use
- [ ] **"What next?" in the side panel** when nothing is selected
- [ ] **Levels as tabs** above the floor: Ground floor, + Roof, + Level
- [ ] Start by choosing: blank, an example, or open a file

What went wrong there, to design against:
- **The wall between two rooms.** Pulling it changed one room and not the other. The rooms then overlapped, a second wall was left behind, the overlap was counted twice in the floor area, and nothing said so. **Our rule: a wall between two rooms is one wall, and moving it changes both.** This is a test every mock-up must pass
- A new room puts the typing cursor in its name, so the next shortcut key is typed as the name
- Double-clicking a measurement opens the name, not the measurement
- It opens with a request for an email address, over the top of the start choices
- About fifteen tools as icons, and the site's own menu beside them

**Workshop Floorplan** (https://workshopfloorplan.com, found by the owner; tried by hand on 24 December 2026). A free planner for home workshops, in the browser. The plainest of the three. Worth taking, ideas only:
- [ ] **Ready-made things people here really use.** Later, and not from a catalogue: the owner goes round the workshops first and collects what is there and its sizes (decided 24 December 2026). Makes and models from the web are not wanted. No business names in the app
- [ ] **Start from a common shell:** one click on "Large Workshop, 20' × 30'" draws the walls and the big door
- [ ] **Few buttons, all in words:** Add Furniture, Add Tool, Add Wall, Lock Walls
- [ ] **Lock Walls,** so the building stays put while things are moved
- [ ] A new thing needs only a name, a width and a depth
- [ ] A list of the machines on the plan to print, and a black and white print

What went wrong there, to design against:
- **Dragging a machine that lay over a wall moved the wall instead,** though the machine was the thing selected. The wall came right off the building and left a gap. **Our rules: what is selected, or on top, is what moves; and a wall stays joined at its corners.** Both go in the mock-ups' tests, and the shell starts locked
- A machine can be put down through a wall and nothing is said
- The list of machines covers the whole floor, so nothing can be dragged out of it

**Whole-screen canvas with hidden menus, like online maps?** The best evidence found is about websites: a study by Nielsen Norman Group with 179 people found hidden menus were used less, found later and made tasks feel harder, more so on computers than on phones (https://www.nngroup.com/articles/hamburger-menus/). A popular design tool tried floating panels and went back to fixed ones. So: a big canvas, yes; tools out of sight, no. It fits the third mock-up, and the second is still worth building to test that.

No try-outs or panel rounds until the redesign has something to try (owner, 24 December 2026): findings on today's screen would lead down paths that will not matter in a cycle or two. The next round is step 4's.

**For the panel's next round (owner, 31 December): the quick menus.** The small bar beside whatever is chosen has a few of the things that can be done to it; the rest are in the bar along the bottom. Now: an object has Turn, Copy, Row… (when it applies) and Take away. In Traffic a zone has Move or turn (Turn once it is unlocked) and Take away, and most other things only Take away. What they expected and what they came up with when asked are kept apart (owner), because being asked for ideas produces ideas:
1. **Expected.** They do ordinary jobs in the app, in Layout and in Traffic, and are not told that quick menus are the subject. They note each time they went for something and it was not there, was somewhere else, or did something other than they thought: what they were doing, what they expected, what happened
2. **Asked.** Only then the questions below. Each answer is marked as one of: "I expected this while working" (it must match a note from 1), "I would use this", or "nice to have"
3. The second round, with each other's answers, may change how much an idea matters, but nothing moves into "expected" after the fact

The report has the two lists apart, expected first and weighted most. The questions:
- Are these the right few for each kind of thing? What is missing, and what should go?
- What else should have a quick menu: bays, walls, guide lines, buildings, several things chosen at once?
- Traffic on its own: what would each of routes, zones, crossings, signs, barriers and walkways want within reach?

Seen on GitHub only, 31 December: `dragging_doors_and_far_out` failed once ("a door slides along its wall"). 16 tries here passed, some with the browser slowed 8 times. Look into it if it comes back.

### Round 3 of the try-outs (23 December 2026): what to do about it
Four people who came back with last time's notes and four new ones, same tasks. The supervisor's points lead.

First, things the app gets wrong:
- [x] "The options here have everything in" is said when a bay is left out (seen: 10 of 11). It was worse than the words: the tidying could offer a layout with a bay missing, as the floor was clearer without it
- [x] Pallet racking and the packing bench are not counted as racking and benches, so no rows and no word that a job uses only one rack. Go through the whole library
- [x] Marking racks free-standing splits them into kinds, so "Share over all" leaves the rest out
- [x] My projects says "0 objects" when everything is inside a building
- [x] A route that ends in a building's own roller door is told it has nowhere to turn

Then the workshop:
- [ ] Bays nose in from the roller doors, side by side, each in line with a door of its own. Say so when a bay has none
- [ ] A check that a truck can get from the yard into each bay. An option that can't be driven into comes only when there is no other, and says so at the top
- [ ] With bays and no jobs, judge by getting in and out, not by the largest clear area
- [ ] Forklift and goods in near the door, benches beside the bays; benches in one run also when the goal is open space
- [ ] The space round a bay as front, back and sides in one small box. Look again at the 6 m in front
- [ ] Adding a building stays in the layout. From Layout, a building has its name and can be gone into
- [ ] A route carries on through the door to a bay
- [ ] Stairs landing on something downstairs are pointed out

Then believing the figures:
- [ ] Each job's before and after on the option cards, with a word when one gets worse
- [ ] What the number assumes, beside it, and the goods warning on the printed sheet as well
- [ ] Hours as well as metres
- [ ] "659 m per shift now, down 47%" on a saved card reads as if 659 is the new figure
- [ ] "Compare with" puts the layout from before first, under the name it was saved with
- [ ] Two options that read the same are not both shown; space a machine needs is drawn in an option

Small ones:
- [ ] Clicking the project name selects it; ask for a name at the start
- [ ] The library's search box is ready for typing; nothing keeps the last pick when a search finds nothing; the box keeps its height
- [ ] Toolbar buttons keep their places from one object to the next
- [ ] Inside a building the step does not talk about the site
- [ ] Chairs and a trestle table; letters on small objects stay upright
- [ ] Share leads with one picture; the small print is bigger

## Not planned
Accounts, a server, live collaboration and 3D. They would end the "one file, works offline" advantage.

## Not tested yet
Seen once and not explained: in the full garage check, a second search did not offer "Leave out Car". About 330 repeats were fine. The check now records what is on the screen. Seen again on 24 December 2026 in a full run: the check took 55 s where it takes 13 s alone, and the second search only got 7 of 13 in, so it named other things to leave out. The likely cause is a computer too busy for a search that is held to a time. It passed three times alone.

Paper printing, a real touchscreen (double-tap to go into a building too), Firefox and Safari, mouse dragging, the tutorials from start to finish, saving and reopening a project file through the menus, and whether your work computer's browser restricts anything.

## Grid lines that follow the zoom (the owner, 2 January 2027)

- [x] On the screen the lines thin out going out (0.5, 1, 5, 10, 50, 100 m) and come back going in; `gridSteps` in `06-drawing.js`. Snapping keeps the finest squares.
- [ ] Paper still draws the squares it names ("1 grid square = ..."). A very large site may want wider lines there too, with the words to match.

## The large example site, corrected (the owner, 2 January 2027)

- [x] Uses, rooms and the gatehouse put right from the owner's marked-up file; sizes are still from the state's 2021 photo. Loading zones painted red, green walkways and shelters are newer than that photo and were placed by eye.
- [x] Lab to the west and office to the east upstairs, over a technology centre (the owner).
- [ ] Ask the owner whether the insides of the parts warehouse, component rebuild centre and general rebuilds workshop are near the truth (they are guesses).
