/* ===================== WHERE THERE IS STILL ROOM =====================
   Asked for by the owner. Every object has space round it that others must stay off: where someone stands to use it, and what it needs
   kept clear. All of it lies faintly on the floor of the layout, so that what has no tint is free. It is one flat tint: where
   two spaces meet it is no darker. While something is being carried it is stronger. What is chosen shows its own in full, as before */
const SPACE_TINT = '#4d6d8f', SPACE_FAINT = 0.13, SPACE_CARRYING = 0.3;
const carryingThing = () => !!(ui.placing || (ui.drag && ui.drag.moved));
function drawSpaces(items) {
  const px = PX, add = (sh, boxes, x, y) => { for (const [a, b, c, d] of boxes) if (c > a && d > b) g.rect((x + a) * px, (y + b) * px, (c - a) * px, (d - b) * px); };
  // not on walls: nothing goes there anyway
  const bare = (l, x, y) => (tilting ? l : onFloor(l, x, y).filter(([a, b]) => state.grid.cells[(y + b) * state.grid.cols + x + a] !== 2));
  const lay = (t, ro, x, y, off) => {
    const sh = trueShape(t, ro);
    add(sh, hug(sh, ro, boxesOf(bare(ro.access, x, y))), x + off[0], y + off[1]);
    if (ro.room.length) add(sh, hugRoom(sh, ro, boxesOf(bare(ro.room, x, y))), x + off[0], y + off[1]);
  };
  g.save();
  g.beginPath();
  for (const { it, t, ro, x, y, off } of items) {
    if (it.id === ui.selected || selection.has(it.id)) continue;
    // one path for all, so that nothing is tinted twice; a turned one is added to it with the paper turned
    if (ro.tilt) atTilt(t, ro, x + off[0], y + off[1], b => lay(t, b, x, y, off)); else lay(t, ro, x, y, off);
  }
  g.globalAlpha = carryingThing() ? SPACE_CARRYING : SPACE_FAINT;
  g.fillStyle = SPACE_TINT; g.fill();
  g.restore();
}
