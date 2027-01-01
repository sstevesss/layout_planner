# Layout Planner: design principles

Read this before you add or change anything a person sees. It is for people and for Claude agents.
`CLAUDE.md` says how the code works and wins where the two disagree. `PLAN.md` says what is next.

**How firm each rule is:** **(owner)** the owner has decided it. **(evidence)** studies or our own try-outs back it. **(craft)** good designers' advice. When two rules clash, the firmer wins; say so in the commit.

## Who it is for

Workshop staff, many of them older, few at ease with software. They come to it now and then, often in a hurry, to answer a real question: will it fit, can we get past, what do I show the boss? They blame themselves when an app is hard, and say nothing. So silence is not proof that it works.

## Where the app stands: alpha (the owner, 1 January 2027)

- **Alpha, now:** anything on the screen may move, merge or be renamed. That people would have to learn it again is no reason to keep something. Choose what is best for someone who opens it for the first time.
- **Beta:** from when the owner is happy with it and coworkers test it in earnest. From then on, moves cost something and need a reason from what testers did.
- **1.0:** shaped by what the beta testers tell us.
- At every stage, plans people have already saved must still open (`CLAUDE.md`, "Do not change").

**Desktop first (the owner, 1 January 2027).** Make it work best on a computer, 1366 wide before anything else. A phone has to keep working, and no more than that: do not polish it, and never let it hold back the desktop.

## First principles

1. **The floor is the point.** Everything else is there to serve it, and stays quieter than it. Nothing covers it but the small card beside what is chosen, and a list while it is open. (owner)
2. **By hand, by dragging, no friction.** A shortcut is an extra, never the only way. (owner)
3. **Easy to find and concise come before fewest clicks.** One click more is fine if it makes a thing easier to find or a menu tighter. Four is not: what sits that deep is moved. (owner)
4. **Useful before beautiful.** Sleek and modern is wanted, and is got by order, space and restraint, never by hiding, thinning or fading what people need. (owner, craft)
5. **Warn, do not block, and say what to do about it.** (owner)
6. **Nobody ever has to wonder whether their work is gone.** Say where a thing went. If a list is empty only because of where they stand, say that, and where the rest is. Anything made (a project, version, bay or building) gets a name, and a date where it helps, so that two can be told apart. (evidence)

## Where things go

7. **One menu answers one question**, such as "what can I add?" or "what can I do with this?", and is named so that people guess what is in it. If an item does not answer the question, it lives elsewhere. (owner)
8. **One home for each thing**, in plain sight, where people look first. A second way in only where people were seen to look and miss. Doors are one: they are in Things and with the walls. (evidence)
9. **For each button added to a bar, one leaves or moves deeper**, chosen by how often it is wanted. What people come for, such as a thing's size, is never what gets pushed out. Nothing is removed from the app without the owner's yes. (owner)
10. **The same verb, the same place.** Beside what is chosen: its name, its size, and four words, with More third and Remove last. Everything else is under More. Move, turn, copy, take away, name and size sit alike for a thing, a bay, a wall, a walkway and a route, and do not shift with the width of the screen. (evidence)
11. **Answer where the eye is.** What is done to a thing is beside it. A change far from what was clicked is easily missed. (evidence)
12. **Nothing only behind a right click, double click, key or hover.** (owner)
13. **Always a name and a way out.** Every panel, tool and mode says what it is and has a plain way back. Undo takes back the last thing done to the plan, never something the person did not notice. (evidence)
14. **Nothing that needs a tour.** One hint, where and when it is needed, at most. (evidence)

## Words and pictures

15. **Words on buttons.** Only close, undo, redo, plus, minus and the bin may go without. A tooltip does not count as a word. A number or name that can be pressed looks as if it can. (evidence)
16. **Plain words, as said on a workshop floor**, a verb first for what a button does. The same word for the same thing everywhere. (owner)
17. **Grey what will work later and say what it needs. Hide what never can.** If more is grey than not, show a shorter set. (evidence is thin)
18. **Say what just happened**, shortly, and offer Undo where it matters. An error says what to do next. (craft)
19. **An empty place says what to do first.** Do not show tools that can do nothing yet. (craft)
20. **One picture, one meaning.** No two tools with look-alike icons. (evidence)

## The look

21. **Order of importance.** One main action on a screen, a few quieter, the rest quiet. To make something stand out, first quieten what is around it. (craft)
22. **Blue is the main action or what is in use. Amber needs attention.** Colour never says a thing alone. Taking away is not loud red until it is being confirmed. (owner, craft)
23. **Icons weigh more than words**, so they are softer in colour where both stand together: one grey, and blue only when in use. (owner)
24. **Space before lines.** More room around a group than inside it. Use a border only where space, a tint or a shadow will not do. (craft)
25. **Titles of sections are small labels**; what is in them is the point. (craft)
26. **Readable first.** Text contrast at least 4.5 to 1, in light and dark. No thin weights, no pale grey for anything needed. Things to press at least 24 px either way, 40 px on a touch screen. (evidence)
27. **Sizes come from small fixed sets**, as CSS variables, never picked by eye. Add no new value: `tests/design.py` sees to it. (owner)

| | Set |
|---|---|
| Text | 12, 14, 16, 20, 24 px. 14 for what people read and press, 12 only for side notes |
| Weight | 400 and 600 |
| Space | 4, 8, 12, 16, 24, 32, 48 px |
| Corners | 6 small, 10 usual, 16 large, and round |
| Shadow | `--shadow` for what rests, `--lift` for what floats |

## How it behaves

28. **Work the way people already know** from their phone and everyday programs, unless there is a good reason not to. What they expect is right until try-outs show otherwise. (evidence)
29. **Let the app carry the hard part.** Some of planning is simply complicated; the app should take that on, not the person. Simple never means leaving out what they need to decide. (craft)
30. **Take what people type as they write it**: `3.5`, `3.5 m`, `3,5` or `3500 mm`. Say how it was understood. (craft)
31. **Answer at once**, within about 0.4 seconds; if it takes longer, show that it is working. Progress shown is real, never made up. (craft)
32. **Make the end feel good.** People remember the high point and the finish: for us, the plan that fits and the sheet for the boss. (craft)

## Before you build

- Which real job is this for, and how often is it wanted: all the time, every session, now and then, seldom?
- Where would someone look for it first? If you cannot tell, ask fresh eyes before you build.
- What does it push out, and does its menu still answer one question?
- What does it say when there is nothing there, when it cannot be done, and when it is done?
- Does it work by mouse, by touch and by keyboard, at 1366 wide first, then at 1024, in light and dark? Does a phone still work?
- Sketch it in grey, get the order right, then add colour.

## How to judge it

**Good looks hide faults**: people forgive, and overlook, more in something handsome. So when comparing structures, give them the same finish, and judge the finish by itself.

In this order: did they get it done; was the first place they looked the right one; how many wrong places did they open; how far did they scroll and travel; was there anything they had to know; and last, how many clicks. Agents in try-outs are a hint, people on the floor are the proof. Keep what someone **expected** while working apart from ideas they gave **because they were asked**.

## Where this comes from

The owner's decisions; our try-outs; Refactoring UI (Wathan and Schoger); Figma's UI design principles; UX Design Institute's UX principles; Laws of UX (Yablonski); Nielsen Norman Group on hidden menus, noticing changes and usability; WCAG 2.2; studies of older people using touch screens and icons. All in our own words. We part from them where they hide secondary actions until hover or fade text: that does not suit the people above.
