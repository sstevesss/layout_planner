# The Layout Planner: a model of the app

For an agent new to this code. Names, not line numbers. Read `CLAUDE.md` first. All of `src/js` is one script with one shared scope, joined in file-name order; `build.py` makes `index.html`.

## The ideas

**The one floor.** `state` is the floor that is open: the site, or one storey of a building. Every tool works on it alone. `serialize()` writes one floor, `serializeProject()` the whole project; `deserialize()` reads. `state` is null while a project is being opened. Lengths: the grid is squares of `grid.cellSize` metres. Check the unit of every field, they differ:

| Idea (screen word) | In code | Lives in `state` (saved key) | Units, measured from | Change it through | Owner |
|---|---|---|---|---|---|
| Thing ("object") | `instance`, `it` | `instances` {id,typeId,x,y,r,placed,pinned,label,note,group,m?} | x,y squares; r quarter-turn index; `m` {x,y,from,a}: metres to top left of true body box | `putAt`, `putPlace`, `placeAtAngle`, `putBack`; remove `askDelete`/`removeSelected` | 02d, 22c |
| Kind of thing | `type` | `types` {id,name,color,qty,libraryKey,cells,access,wall,danger,fill,zoneId,clear,size} | `cells` squares in the type's frame; `size` {w,d} m; `clear` m | `openEditor`/`saveEditor`, `libType`, `setItemSize`; bump `rev` (shape cache) | 10, 18, 22 |
| Wall, fence | `line` | `grid.lines` {id,a,b,t,fence?} (saved in `grid`) | metres from floor top left | `addWallLine`, `moveWall`, `setWallLength`, then `wallsChanged`; `layWalls` | 02b, 20c, 28d, 28h |
| Painted floor, wall, keep clear, walkway squares | `cells` | `grid.cells`: 0 outside, 1 floor, 2 wall, 3 keep clear, 4 green walkway (`grid.data`) | squares | `setCell`, `paintAt`, `applyRect` | 07 |
| Walkway (drawn) | `path` | `grid.paths` {id,pts,w,sharp} | metres | `startPath`, `changePath`, `PATH_ACTS`; `relayPaths` | 20e, 20f, 28m-path-tool |
| Door, window, gate | a thing whose type goes in a wall (`isDoor`, `isGate`) | `instances` | as a thing | as a thing; `placeInWall`, `followDoors` | 18, 20e-gates, 20g |
| Bay | `zone` (also `bay`) | `zones` {id,name,color,box?} + `grid.zones` (square -> zone number 1..35) | `box` {x,y,w,h,turn} in **squares**, only when turned or off grid | `layBay`, `addBay`, `removeBay`, `tidyBox` | 24e, 27f, 28c |
| Building (on the site) | a traffic `area` with `kind:'building'` | `traffic.areas` {id,kind,x,y,w,h,turn?,cut?,name} | **squares**; turn in degrees | `addBuilding`, `BUILDING_ACTS`, `EDIT_ACTS`, `turnArea` | 23e, 28f, 28g |
| Inside of a building | `place` | `places` [{area, storeys}] on the **site's** state only | `ox,oy`: metres from the area's corner to its floor's corner | `placeMade`, `openPlace`, `goFloor` | 23b |
| Storey | `storey`/`floor`; field `s` is a whole `state` | `places[].storeys` {id,name,ox,oy,s} (saved `floor`) | | `addStorey`, `goStorey`, `renameStorey`, `removeStorey` | 23c |
| Site | the root floor | `siteState()`; `site` = {root, at:{area,storey}} is **where you are** | | `goFloor`, `backToSite` | 23b |
| Vehicle route | `route` | `traffic.routes` {id,name,vehicle,width,twoWay,pts,often?,reverse?,from?} | `pts` **squares**; `width` **metres** | `finishDraft`, `changeThing`, `addPoint`, `removePoint`, `deleteSelected` | 25 |
| Area (traffic) | `area` | `traffic.areas` (+how,truck,tall,who,hours,note…) | squares | `addArea`, `changeThing`, `turnArea` | 25, 24b |
| Crossing | `crossing` | `traffic.crossings` {id,x,y,width} | x,y squares; width m | `addCrossing` | 25 |
| Sign, and points (gate, radio, spill kit) | `sign`, "point" | `traffic.signs` {id,type,x,y,value,unit,dir} | squares | `addSign` | 25, 24b |
| Barrier | `barrier` | `traffic.barriers` {id,pts} | squares | draft then `finishDraft` | 25 |
| Written plan, checklist | `info`, `answers`, `fleet`, `people`, `accepted` | in `traffic` | | `setInfo`, `setRow`, `acceptIssue`; opened from Print or share by `openWritten`. Only printed, and read by the checklist | 26, 25c |
| Job | `job` | `jobs` {id,name,color,freq,often?,loop,visible,steps,spread?} | `steps`: a type id, a specific thing, or a bay (`specificId`, `areaId`) | `newJob`, `startPicking`, `moveStep`, `setOften` | 24, 20-checks |
| Placement rule | `rule` | `rules` {id,a,b,kind:'near'/'apart',dist,keep?} | a,b **type** ids; dist m | `keepApart`; older ones still open and count | 13, 16b |
| Near or apart wish | `wish` | `wishes` {id,a,b,want,why} | ends `thing:id`, `zone:id`, `area:id` | `askWish`, `saveWish`, `dropWish` | 28n |
| Guide line | `guide` | `guides` {id,a,b,from} | metres; `from` degrees | `addGuide`, `changeGuide`, `GUIDE_ACTS` | 28e |
| Markup | `mark` (`pens` is the tool's own state) | `marks` {id,kind,color,px,pts,text?,len?,open?} on each floor; never part of the plan: nothing may measure, block or count by it | metres; `px` (width) in points of the screen, the same at every zoom. On a canvas of its own, `#ink` (`drawInk`) | `setMarks`, `setMarkInk`; drawn with `ui.mode` 'markup' | 03c |
| Ground | `ground` (`gt` is the tool's own state) | `ground` {id,kind,pts,w?,soft?} on each floor, from the bottom up; `w` makes it a strip. Takes up no room and refuses nothing; only `groundIssues` reads it (what a route drives over) | metres, never squares. Drawn first of all in `drawBase`, as strongly as `ui.groundShow` says | `setGround`, `groundHow`; drawn with `ui.mode` 'ground' | 03d |
| Site plan picture | `bg` | `bg` (saved `sitePlan`) {src,x,y,w,h,mpp,opacity,show} | squares/pixels per `mpp`, see 12 | `loadPlanFile`, `calClick` | 12 |
| Version (saved layout) | `snapshots`, `sn` | `snapshots` {id,name,created,pos,kept,v8meta} | `kept`: packed whole floor | `saveSnapshot`, `restoreSnapshot` | 14 |
| Project | `proj` (browser bookkeeping) | localStorage `5s-layout-project-<id>` {rev,changed,data} | | `openProject`, `newProject`, `copyProject`, `deleteProject` | 23 |
| Favourite | `fav` | not in `state`: localStorage `5s-layout-favourites` | metres from its middle | `saveFav`, `takeFav`, `changeFavs` | 27g |
| Settings | `settings` | `state.settings` (view, uiMode, snap, strictDrops, aisle, walkwayLevel, goal…) | | as their controls | 04 |
| View switches | `ui.show*` | localStorage `layout-planner-view-v1`; look `5s-look` | | `VIEW_BOXES`, `wireView` | 16 |

## One name, several meanings (and the reverse). Agents go wrong here

- **zone**: `state.zones` are bays (older plans called some "Named areas"; the two are one now). `25c-zone-rules.js`, `PEOPLE_ZONES`, `WORK_ZONES` are about traffic **areas**. A type's **exclusion zone** is `danger`. `grid.zones` are bays.
- **area**: a traffic area (including buildings); `places[].area` is its id. `areaId(step)` in a job means a **bay**. "New work area" in a job makes a bay. `state.name` defaults to "Untitled work area" (the project). `renderAreaInfo` is about the drawing's size.
- **room**: four walls drawn at once (`startBox`); also "bay or room" for a closer look; `room(kind)` in 25 asks whether a list has space; `t.clear`/`roomCells` is the space to keep clear; `truckRoom` is the swept path.
- **place**: an inside of a building (`places`); also where a thing stands (`putPlace`, `place` option in `dropPlacing`), and putting down (`ui.placing`).
- **walkway**: a drawn `grid.paths` line. Painted squares (value 4) can no longer be made, but plans that have them open and show them. `walk*` in jobs and 13 means walking distance.
- **wall**: a line, painted squares (value 2), or a type's `wall` side. `ui.wall` also holds a **walkway** id.
- **bay**: `bay` (28c) is the floating card's state; `isBay(area)` also counts traffic areas that cannot be gone into; `ui.focus` {kind:'area'|'zone'}.
- **path**: `grid.paths` walkways, `pathTool`; also job walking paths (`ui.showPaths`, `legPath`, `pathsOf`) and truck swept paths.
- **point**: a vertex, or a kind of sign. **`snapshots`** = versions on the screen, saved layouts in the code (never "saved project"). **step**: job stop, and `goStep(n)` panel step (`ui.step`, `ui.tstep`), and undo step.
- **sel**: `selection` (things, a Set), `ui.selected` (one thing), `ui.wall`, `ui.guide`, `ui.building`, `ui.traffic.sel`, `bay.id`, `wt.corner`: six or more separate "what is chosen".

## How they relate

```mermaid
graph TD
  Project --> Site
  Site --> Floor[floor = state]
  Site -->|places| Place
  Place -->|area id| Building[traffic area kind building]
  Place --> Storey --> Floor
  Floor --> Things -->|typeId| Types
  Floor --> Lines[walls and fences]
  Floor --> Paths[walkways]
  Floor --> Bays[zones]
  Floor --> Traffic --> Areas & Routes & Signs & Crossings & Barriers
  Jobs -->|steps| Types & Things & Bays
  Rules -->|a,b| Types
  Wishes -->|a,b| Things & Bays & Areas
  Saved[saved layouts] -->|packed copy| Floor
```

| Relation | Which |
|---|---|
| contains | project > site > places > storeys > floors; floor > types, instances, grid, zones, jobs, rules, snapshots, guides, marks, wishes, traffic |
| stands in | a thing is in a bay or area only by position (`cellsOf`, `bodyInBox`); nothing stores it |
| joined to | walls by equal ends (`joinedWalls`); walkways by shared points and doors (`joinedTo`, `followDoors`); stairs, lifts, ramps share ids across storeys (`passJoiners`); routes carry over at doors (`shareRoutes`) |
| refers to | places>area id; jobs>type/instance/zone ids; rules>type ids; wishes>end refs; snapshots>instance ids in `pos` |
| derived from | `grid.cells` from lines and paths (`layWalls`, keeps `under`, `pathUnder`); bay squares from `box`; walking, checks, safety notes from everything (`evalNow`, `checkLayout`, `trafficIssues`) |

## Rules that must hold

- Move or turn a thing only through `putAt` and the helpers on it (`tests/exact.py`). Never write `x`, `y`, `r`. An `m` is replaced, never edited; it counts only while it matches its squares (`trueAt`).
- Build nothing new on squares. Where exact shapes matter use outlines (`lineOutline`, `areaOutline`, `outlineNow`).
- `pushUndo()` **before** a change, `refreshAll()` (or `trafficChanged()` for traffic) **after**.
- Saved files: keys `app` (`APP_ID`), `o.v8`, `v8meta` stay. New data older versions would lose: give `needs` (`needsOf`) and raise `UNDERSTANDS`. Files are untrusted: read through `deserialize`, `cleanTraffic`, `readFav`, `readShared`.
- localStorage keys in CLAUDE.md stay; `5s-layout-planner-autosave-v1` is never deleted.
- Buildings, areas (and bays) move only when unlocked (`editing()`, `areaLoose`, `bayLoose`). Warn, do not block. The card beside what is chosen: four words at most, Remove last; the rest under More. Nothing else covers the floor.
- A bay or room is a view of its floor; only storeys are separate floors. Anything crossing a wall goes through `20b-whole-site.js`.

## Modes and what is chosen

| State | Set by | Held in | Changes |
|---|---|---|---|
| Layout / Traffic | `goLayout`, `goTraffic` | `ui.view`, `settings.view` | strip, panels, menu rows, bottom bar |
| arrange / paint / measure / traffic | `setMode` | `ui.mode` | what a press on the floor does |
| traffic tool, draft, chosen | `setTool`, `selectThing` | `ui.traffic.tool/draft/sel` | drawing and details panel |
| thing(s) chosen | click, box, `focusItem` | `selection`, `ui.selected` | the card beside it and More (`pickedCard`, `placeNear`, `drawMore`) |
| thing in the hand | `takeFromShelf`, `startPlacing` | `ui.placing` | R turns, Esc stops |
| wall / walkway / guide chosen or drawing | `startWall`, `startBox`, `startPath`, `startGuide` | `wt`, `pathTool`, `ui.wall`, `ui.guide` | `wallBar`, `pathBar`, `guideBar` |
| bay card / bay drawing | `openBayCard`, `startBay` | `bay` | card under the bay |
| looking closer | `goBay`, `lookCloser` | `ui.focus` (not saved) | view, veil |
| inside a building | `openPlace` | `site.at` | which floor `state` is |
| Edit site | `setEditing` (on by itself on an empty site: `es.auto`) | `es` | buildings and areas can be moved |
| building chosen / moving | `buildingAt`, `pickUpBuilding` | `ui.building`, `mv` | `buildingBar` |
| panel open | `openPanel` (a tool's own), `openSide` (an older step), `closeSide` | `ns.side` ('tool' or 'step'), `ns.panel`, `ui.step`/`ui.tstep` | left panel in place of Things |
| More | `openMore` | `ns.panel` 'more', `mp` | follows what is chosen, goes when nothing is |
| check pop-up | `openCheck` | `#checkPop` | what has to be put right, then one safety idea |
| a layout tool lent to Traffic (walkway, measure) | `lend` in `28-new-screen.js` | `ns.lent` | only `ui.mode` changes, and back by itself |
| Move about | `setHand` | `ns.hand` | drag moves the view |
| picking job stops | `startPicking` | `ui.picking` | floor clicks add stops |
| looking at a layout | `previewResult`, `previewSnapshot` | `ui.preview` | read only; `looking()`/`inLayout` swap `state` for drawing |
| door from site / picture tools / wish picking | `startSiteDoor`, `setBgTool`, `askWish` | `ui.siteDoor`, `ui.bgTool`, 28n | next click |

## What happens when

- **A click or drag on the floor:** capture-phase `pointerdown` handlers on `window` in later files (wall 28d, building 28f, edit 28g, bay 28c, near 28n) get first say and stop the event; otherwise 07's `cv` handler (`instanceAt`, `dragStep`) and window `pointermove`/`pointerup`. Traffic: `trafficDown`, `dragTo`, `dragEnd`. So a new tool must be tested against the others, and file order matters.
- **A change:** `pushUndo` (`undoEntry` = `serialize(true)` as text, 60 kept) > change > `refreshAll` (`tidyWishes`, `followDoors`, panels, `updateSelTools`, `scheduleEval` > `evalNow`, `render`, `autosave`). `autosave` waits 600 ms > `saveNow` > `serializeProject` > `storeProject`; another tab's change stops saving (`stopSaving`).
- **Undo:** `undo` > `goToStep` (may change floor) > `restoreFrom`. Never touches saved layouts.
- **Opening a file:** file input > `deserialize` (`newerThanThis`, `unclean`/`cleaned`, `deserializeBase`, paths, lines, traffic, wishes, places) > `makeRoom` > `showState` > `loadState`.
- **Printing:** `openExport` > `exportOpts` > `composeExport`/`composeSheet` (traffic: `composeTraffic`) > `printExport` (`printPicture`, `printPlan`) or `downloadPNG`.
- **Start:** `boot` (99-start) wires, `startProjects`, welcome (`askStart`) if nothing, `startNewScreen`.

## Where to look

| To change | Start at | Checks in tests/ |
|---|---|---|
| strip, side panels | `28-new-screen.js` `LAY_TOOLS`, `drawStrip`, `openSide`; `src/page.html` | new_screen.py |
| the card beside what is chosen | `28b-near-bar.js` `pickedCard` (`thingCard`, `wallCard`, `pathCard`, `areaCard`, `trafficCard`), `placeNear`; a bay's is in `28c-bay-tool.js` | near_bar.py |
| More | `28p-more.js` `moreOf` | near_bar.py, new_screen.py |
| check button and its list | `21-drafts.js` `openCheck`, `drawCheck`; `25d-safety.js` | true_checks.py, traffic_site.py |
| top menus (Projects, versions, Help) | `src/page.html` header; `showMenu` | projects.py, new_screen.py |
| what the acts of a thing do | `07` `SEL_ACTIONS`, `selActs` | using.py, new_screen.py |
| right click, copy, box select | `27e-copying.js` `menuItems`, `openCtxMenu` | copying.py |
| keys | `16-interface.js` `wire`; `trafficKeydown`; `wireDrafts` | using.py, angles.py |
| list of things, library | `27d-shelf.js` `buildShelf`; `18-library.js` `LIBRARY` | shelf.py, library.py |
| placing, sizes, turning, rows | 22*, 22e | sizes.py, resizing.py, turned.py, angles.py |
| walls, doors | 02b, 20c, 28d, 28h | wall_lines.py, doors.py, gates.py |
| walkways | 20e-paths, 20f, 28m-path-tool | paths.py |
| bays | 24e, 27f, 28c, 28m-bay-numbers, 28l | bay_handling.py, compare.py |
| buildings, storeys, site | 23b-23e, 28f, 28g | places.py, move_building.py, edit_site.py |
| traffic plan | 24b, 25*, 26 | traffic.py, traffic_site.py, traffic_written.py, truck_room.py |
| jobs, walking, optimiser | 24-jobs, 09*, 01-optimiser-core | jobs.py, search.py, trips.py (`optimiser_results.json`) |
| save, open, projects | 04, 23, 27g, 28j | saved.py, projects.py, sharing.py, favourites.py |
| print | 15-export, 26 | screens.py, case_sheet.py |
| checks and safety | 20-checks, 25c, 25d | true_checks.py, whole_site.py |

## Traps

- Buttons shown differ by name for one act: `data-a` (thing bar, but `data-a` also in job cards and review), `data-w` walls, `data-k` walkways, `data-g` guides, building acts (`BUILDING_ACTS`) as `b` and bay acts as `y`, written in code as `['b', 'name', …]`, `data-ed` Edit site, `data-t` traffic. Always select inside `#nearBar`, `#bayCard` or `#morePanel`.
- Turn, Copy and Remove of a thing are in `#nearBar`; the rest is under More (`#morePanel`), which is drawn only while it is open. The bottom bar never changes with what is chosen.
- `docs/features.json`: clicks on a phone are empty where they have not been counted since the menus moved (1 January 2027).
- The welcome screen's traffic choice switches view; in a script, set the view first.
- `#trafficTools` is hidden until the Traffic view's strip is shown; a hidden button cannot be clicked by a test.
- A new blank floor has painted walls, not `grid.lines`: draw walls before testing wall tools.
- Editing a type with more than one thing asks "one or all" first (`editScope`).
- A bay built by painting has no `box`; `bayShape` is null if it is not a rectangle.
- Lettering is wider on GitHub's machines; timed searches fail on a busy computer.
- Do not edit `index.html`, `src/icons.svg`, `reference/`.
