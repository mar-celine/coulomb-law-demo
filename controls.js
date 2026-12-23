// ----- Dragging, by mouse or touch -----

let held = null;                          // what is being dragged, if anything
let lastTap = { thing: null, time: 0 };   // to notice a double tap
let turned = false;                       // has the page been turned yet?
let editing = false;                      // are the shapes being reshaped?

const alike    = (a, b) => a.q * b.q > 0;
const movable  = () => [probe, ...charges];
// Charges come in steps of 0.5
const toHalf   = (value) => Math.round(2 * value) / 2;

// Where the finger or mouse is on the screen, in meters at the scale of the
// play area
function pointer(event) {
  const { play, bar, shrink } = edges();
  return { x: (event.offsetX / scale - play[2] / 2) / shrink,
    y: (bar + play[3] / 2 - event.offsetY / scale) / shrink };
}

// The thing in the bar at this place, if there is one. The bar never shrinks.
function inBar({ x, y }, list) {
  const { shrink, slot } = edges();
  return nearest({ x: x * shrink, y: y * shrink }, list, 0.6 * slot);
}

// The same place on the page, unless it is outside the play area
const pointOn = (screen) => inPlay(screen) ? onPage(screen) : screen;

// Find what is under the finger. Things from the bar are added to the lists
// here.
function pickUp(screen) {
  if (inPlay(screen)) {
    const handle = editing &&
      nearest(onPage(screen), shapes.flatMap(handlesOf), 0.3);
    if (handle) return handle;
    const inUse = movable().map(thing => ({ thing, ...onScreen(thing), z: 0 }));
    return nearest(screen, inUse, 0.3)?.thing ??
      nearest(onPage(screen), shapes, 1);
  }
  const fromKit = inBar(screen, kitCharges());
  if (fromKit) {
    charges.push(Object.assign(fromKit, screen));
    return fromKit;
  }

  // Picking another kind of probe swaps it on the spot. It can also be dragged
  // from the bar.
  const kind = inBar(screen, probeBoxes());
  if (kind) { probe.q = kind.q; return probe; }

  const box = inBar(screen, shapeBoxes());
  if (box && !shapes.includes(box.shape)) {
    shapes.push(Object.assign(asNew(box.shape), screen));
    return box.shape;
  }
}

canvas.onpointerdown = (event) => {
  document.activeElement?.blur();            // finish typing in the panel
  if (held || !event.isPrimary) return;
  const screen = pointer(event), start = pointOn(screen);
  const box = inBar(screen, presetBoxes());
  if (box) { usePreset(box.preset); draw(); return; }
  if (inBar(screen, [barSpot(3, 2)])) { editing = !editing; draw(); return; }

  const thing = pickUp(screen);
  if (thing?.shape)
    held = { handle: thing, start, x: thing.x, y: thing.y,
             riders: ridersOf(thing.shape) };
  else if (thing === probe && !inPlay(screen))      // it jumps to the finger
    held = { thing, screen, start, ...start, riders: [] };
  else if (thing)
    held = { thing, screen, start, x: thing.x, y: thing.y,
             riders: shapes.includes(thing) ? ridersOf(thing) : [] };
  else if (showLines && inPlay(screen))             // turn the page
    held = { screen, turn, tilt };
  else return;
  canvas.setPointerCapture(event.pointerId);
  draw();
};

// Stop phones from treating a drag as a scroll or a double tap as a zoom.
canvas.addEventListener("touchstart", (event) => event.preventDefault(),
  { passive: false });

canvas.onpointermove = (event) => {
  if (!held || !event.isPrimary) return;
  const screen = pointer(event), point = pointOn(screen);
  if (!held.thing && !held.handle) {
    turned = true;
    turn = held.turn + 0.8 * (screen.x - held.screen.x);
    tilt = clamp(held.tilt + 0.8 * (screen.y - held.screen.y), -1.3, 1.3);
    return drawSoon();
  }
  // It always stays in the play area
  if (held.thing === probe && !inPlay(screen)) return;
  let target = { x: held.x + point.x - held.start.x,
    y: held.y + point.y - held.start.y };
  if (held.handle) {
    editShape(held.handle, target, held.riders);
    return drawSoon();
  }
  if (inPlay(screen)) target = clampToPage(target);
  if (shapes.includes(held.thing)) moveShape(held.thing, target, held.riders);
  else Object.assign(held.thing, snap(held.thing, target));
  drawSoon();
};

canvas.onpointerup = canvas.onpointercancel = (event) => {
  if (!held || !event.isPrimary) return;
  const { thing, screen } = held;
  held = null;
  if (!thing) return;

  // Anything dropped outside the play area is taken away.
  charges = charges.filter(inPlay);
  shapes  = shapes.filter(inPlay);

  // A charge dropped on a like charge combines with it.
  const partner = charges.find(c =>
    c !== thing && alike(c, thing) && together(c, thing));
  if (partner && charges.includes(thing)) {
    partner.q += thing.q;
    partner.pieces += thing.pieces;
    charges = charges.filter(c => c !== thing);
  }

  // Two quick taps on the same charge pop one off.
  const tapped = distance(pointer(event), screen) < 0.08;
  const quick = event.timeStamp - lastTap.time < 500;
  if (tapped && quick && thing === lastTap.thing) {
    popOne(thing);
    lastTap = { thing: null, time: 0 };
  } else {
    lastTap = { thing: tapped ? thing : null, time: event.timeStamp };
  }
  draw();
};

// The nearest point that is on the page
function clampToPage({ x, y }) {
  const { right, top } = edges();
  return { x: clamp(x, -right, right), y: clamp(y, -top, top) };
}

// Charges snap to shapes and to like charges, and the probe snaps to shapes. A
// point that is already taken by some other charge is skipped.
function snap(thing, target) {
  if (!inPlay(target)) return target;
  const others = charges.filter(c => c !== thing);
  const like   = others.filter(c => thing !== probe && alike(c, thing));
  const taken  = others.filter(c => !like.includes(c));
  const free   = [...like, ...shapes.flatMap(snapPoints)]
    .filter(p => !taken.some(c => together(c, p)));
  // Exactly on a charge, within half a pixel
  const under  = thing === probe && nearest(target, taken, 0.005);
  const { x, y } = under || (nearest(target, free, 0.25) ?? target);
  return { x, y };
}

// What sits on a shape's points: which point, and where it is now
function ridersOf(shape) {
  return movable()
    .map(thing => ({
      thing, x: thing.x, y: thing.y,
      point: snapPoints(shape).findIndex(p => together(p, thing)),
      dx: thing.x - shape.x, dy: thing.y - shape.y,
    }))
    .filter(({ point }) => point >= 0);
}

// What you can drag to change a shape: the corners of the triangle, or the
// sides of the square
function handlesOf(shape) {
  return placed(shape, shape === square ? shape.middles : shape.corners)
    .map((p, index) => ({ shape, index, ...p }));
}

// Move one corner of the triangle or one side of the square. Special shapes are
// easy to find, because the corner or side is pulled in when it comes close to
// one.
function editShape({ shape, index }, target, riders) {
  const { right, top } = edges(), corners = placed(shape, shape.corners);
  const x = clamp(target.x, 0.2 - right, right - 0.2);
  const y = clamp(target.y, 0.2 - top, top - 0.2);
  const pull = (value, places) =>
    places.find(place => Math.abs(place - value) < 0.08) ?? value;
  if (shape === triangle) {
    const a = corners[(index + 1) % 3], b = corners[(index + 2) % 3];
    const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    // Three equal sides
    const equal = [rootThree / 2, -rootThree / 2].map(f =>
      ({ x: middle.x - f * (b.y - a.y), y: middle.y + f * (b.x - a.x) }));
    const spot = nearest({ x, y }, equal, 0.12) ??
      { x: pull(x, [a.x, b.x, middle.x]), y: pull(y, [a.y, b.y, middle.y]) };
    // Lengths of a side that is level or upright
    const simple = [-3, -2.5, -2, -1.5, -1, 1, 1.5, 2, 2.5, 3];
    for (const c of [a, b]) {
      if (spot.x === c.x) spot.y = c.y + pull(spot.y - c.y, simple);
      if (spot.y === c.y) spot.x = c.x + pull(spot.x - c.x, simple);
    }
    corners[index] = { x: spot.x, y: spot.y };
    const far = Math.min(...corners.map((c, i) =>
      distanceToLine(c, corners[(i + 1) % 3], corners[(i + 2) % 3])));
    if (far < 0.4) return;                           // too flat
  } else {
    // The sides are left, bottom, right and top
    const axis = index % 2 ? "y" : "x", sign = index < 2 ? -1 : 1;
    const opposite = corners[(index + 2) % 4][axis];
    const length = sign * ((axis === "x" ? x : y) - opposite);
    const simple = [shape.sides[(index + 1) % 4], 1, 1.5, 2, 2.5, 3, 4];
    const place = opposite + sign * Math.max(0.5, pull(length, simple));
    corners[index][axis] = corners[(index + 1) % 4][axis] = place;
  }
  setCorners(shape, corners);
  for (const { thing, point } of riders)
    Object.assign(thing, snapPoints(shape)[point]);
}

// A shape carries its riders along. If it is taken out of play, they stay where
// they were.
function moveShape(shape, target, riders) {
  const { right, top } = edges();
  const leaving = !inPlay(target);
  const fit = (value, low, high) =>
    low > high ? (low + high) / 2 : clamp(value, low, high);
  shape.x = leaving ? target.x
    : fit(target.x, 0.2 - shape.left - right, right - shape.right - 0.2);
  // More room on the side with the text
  const below = hasSideBelow(shape) ? 0.3 : 0.2, above = 0.5 - below;
  shape.y = leaving ? target.y
    : fit(target.y, below - shape.bottom - top, top - shape.top - above);
  for (const { thing, dx, dy, x, y } of riders) {
    thing.x = leaving ? x : shape.x + dx;
    thing.y = leaving ? y : shape.y + dy;
  }
}

// Split one piece off a combined charge and put it in a clear spot beside it.
function popOne(charge) {
  if (!charges.includes(charge) || charge.pieces < 2 || Math.abs(charge.q) < 1)
    return;
  const spots = [0, 45, 90, 135, 180, 225, 270, 315].map(degrees => {
    const angle = degrees * Math.PI / 180;
    return { x: charge.x + 0.5 * Math.cos(angle),
             y: charge.y + 0.5 * Math.sin(angle) };
  }).filter(inPlay);
  const spot = spots.find(s => !nearest(s, movable(), 0.4)) ?? spots[0];
  const piece = Math.sign(charge.q) *
    Math.max(0.5, toHalf(Math.abs(charge.q) / charge.pieces));
  charge.q -= piece;
  charge.pieces -= 1;
  charges.push({ q: piece, pieces: 1, ...spot });
}

$("#view").onclick = () => {
  showLines = !showLines;
  // Start straight above the page, so that nothing moves
  resetTurn();
  draw();
};

$("#hide").onclick = () => {
  showField = !showField;
  draw();
};

// If the regions change size, bring everything back into view.
window.onresize = () => {
  size = measure();
  placeText();
  for (const thing of movable()) {
    const rides = (shape) => ridersOf(shape).some(r => r.thing === thing);
    if (!shapes.some(rides)) Object.assign(thing, clampToPage(thing));
  }
  for (const shape of shapes) {
    moveShape(shape, clampToPage(shape), ridersOf(shape));
  }
  Object.assign(probe, clampToPage(probe));
  draw();
};
// When a phone or tablet is turned, the canvas can get its new size after the
// window says that it changed.
new ResizeObserver(window.onresize).observe(canvas);

// Each button shows its view for a probe at the top of a triangle, with a + and
// a − below it.
const icons = [
  svgArrow(6, 20, 28, 0, "currentColor", 2),
  svgArrow(15, 20, 10, -17, "currentColor", 2) +
    svgArrow(15, 20, 10, 17, "currentColor", 2),
  svgArrow(6, 32, 28, 0, black, 2.5) +
    svgArrow(6, 32, 14, -24, "currentColor", 2) +
    svgArrow(20, 8, 14, 24, "currentColor", 2),
];
document.querySelectorAll("#probeTabs [role=tab]").forEach((tab, i) => {
  tab.innerHTML = `<svg viewBox="0 0 40 40">${icons[i]}</svg>`;
  tab.onclick = () => {
    probeTab = i;
    draw();
  };
});

// Drag the handle to share the height of a phone between the play area and what
// is below it.
const pull = $("#pull");
pull.onpointerdown = (event) => pull.setPointerCapture(event.pointerId);
pull.onpointermove = (event) => {
  if (!pull.hasPointerCapture(event.pointerId)) return;
  pulledTo = event.clientY / scale - edges().bar;
  drawSoon(window.onresize);
};

$("#toggle").onclick = () => {
  showCalculation = !showCalculation;
  window.onresize();
};

// ----- The panel: exact charges and coordinates, and a link to share -----

const panel = $("#panel");
const numberBox = (key, label, step) =>
  `<input data-key="${key}" type="number" step="${step}"
    aria-label="${label}">`;
const stepper = (key, label, step = 0.5) => `<span class="stepper">
    <button data-step="${-step}" aria-label="Less">−</button>
    ${numberBox(key, label, step)}
    <button data-step="${step}" aria-label="More">+</button>
  </span>`;
$("#unitStepper").innerHTML = stepper("unit", "Unit charge");
$("#linesStepper").innerHTML = stepper("lines", "Field lines per charge", 4);
// The things that have a row in the panel
const inPanel = () => [...charges.filter(inPlay), probe];

$("#menu").onclick = (event) => {
  panel.hidden = !panel.hidden;
  event.currentTarget.ariaExpanded = !panel.hidden;
  updatePanel();
};

// Show the numbers as they are now, except in the box where someone is typing.
function updatePanel() {
  if (panel.hidden) return;
  const things = inPanel(), rows = $("#things");
  const row = (thing, i) => {
    const isProbe = thing === probe;
    const name = isProbe ? `the ${probeName()}` : `charge ${i + 1}`;
    const symbol = isProbe ? (probe.q ? "Test" : "Probe")
      : slashedQ + (things.length > 2 ? `<sub>${i + 1}</sub>` : "");
    const charge = !isProbe ? stepper("q", name)
      : `<span>${probe.q ? signed(probe.q) : "none"}</span>`;
    return `<div class="row">
        <span>${symbol}</span>
        ${charge}
        ${numberBox("x", `x of ${name}`, 0.1)}
        ${numberBox("y", `y of ${name}`, 0.1)}
      </div>`;
  };
  // Which rows there are
  const kind = things.length + " " + probe.q;
  if (rows.dataset.kind !== kind) {
    rows.innerHTML = things.map(row).join("");
    rows.dataset.kind = kind;
  }
  const fill = (input, value) => {
    if (input !== document.activeElement) input.value = value;
  };
  things.forEach((thing, i) => {
    for (const input of rows.children[i].querySelectorAll("input")) {
      const { key } = input.dataset;
      fill(input, key === "q" ? thing.q : +thing[key].toFixed(2));
    }
  });
  fill($("[data-key=unit]"), unitCharge);
  fill($("[data-key=lines]"), linesPerCharge);
  document.querySelectorAll(".unitName")
    .forEach(name => name.textContent = unit);
  document.querySelectorAll("#units button")
    .forEach(button => button.ariaPressed = button.dataset.unit === unit);
  $("#link").value = setupLink();
}

// Change one number: the charge q or the coordinate x or y of a thing, the unit
// charge, or the number of field lines.
function edit(thing, key, value) {
  if (!Number.isFinite(value)) return;
  if (key === "x" || key === "y") {
    const spot = clampToPage({ x: thing.x, y: thing.y, [key]: value });
    if (thing === probe || !charges.some(c => c !== thing && together(c, spot)))
      Object.assign(thing, spot);
    return;
  }
  if (key === "lines") {
    linesPerCharge = clamp(4 * Math.round(value / 4), 4, mostLines);
    return;
  }
  value = toHalf(value);
  if (key === "unit") {
    value = clamp(value, 0.5, mostCharge);
    // Leave charges alone that were set one by one
    for (const c of charges)
      if (Math.abs(c.q) === c.pieces * unitCharge)
        c.q = Math.sign(c.q) * c.pieces * value;
    unitCharge = value;
  } else if (value !== 0) {
    const most = Math.max(mostCharge, Math.abs(thing.q));
    thing.q = clamp(value, -most, most);
  }
}

panel.onchange = ({ target }) => {
  if (!target.dataset.key) return;
  const row = [...$("#things").children].indexOf(target.closest(".row"));
  edit(inPanel()[row], target.dataset.key,
    target.value === "" ? NaN : +target.value);
  // So that the box shows the new number
  target.blur();
  draw();
};

panel.onclick = ({ target }) => {
  // The numbers stay the same, but in the other unit
  if (target.dataset.unit) {
    unit = target.dataset.unit;
    draw();
    return;
  }
  const step = +target.dataset.step;
  if (!step) return;
  const input = target.parentElement.querySelector("input");
  const value = +input.value + step;
  // From −0.5 straight to +0.5
  input.value = value === 0 && input.dataset.key !== "unit" ? step : value;
  input.dispatchEvent(new Event("change", { bubbles: true }));
};

// A setup as a short code of letters and numbers, such as
// u10q10x0y0p0x0y-12000. The letters are u: unit charge, q: a charge, p: the
// probe (charges are in tenths of a nC or μC), t: triangle, s: square, each
// followed by x and y in tenths of a millimeter, m if the charges are in μC,
// h if the field and the force are hidden, and l: field lines per nC or μC, if
// it isn't 12.
function setupCode() {
  const place = ({ x, y }) =>
    `x${Math.round(x * 10000)}y${Math.round(y * 10000)}`;
  const corners = (shape) => placed(shape, shape.corners).map(place).join("");
  return "u" + unitCharge * 10 +
    charges.filter(inPlay).map(c => "q" + c.q * 10 + place(c)).join("") +
    "p" + probe.q * 10 + place(probe) +
    shapes.filter(inPlay).map(shape =>
      (shape === triangle ? "t" : "s") + corners(shape)).join("") +
    (unit === "μC" ? "m" : "") + (showField ? "" : "h") +
    (linesPerCharge === 12 ? "" : "l" + linesPerCharge);
}
const setupLink = () => location.href.split("#")[0] + "#" + setupCode();

// Rebuild the setup from the code at the end of a link.
function openSetup() {
  const code = location.hash.slice(1);
  if (!/^u\d+[a-z0-9-]+$/.test(code) || code === setupCode()) return;
  charges = [];
  const corners = { t: [], s: [] };
  let thing, list;
  showField = true;
  unit = "nC";
  linesPerCharge = 12;
  for (const [, letter, digits] of code.matchAll(/([a-z])(-?\d*)/g)) {
    const number = +digits || 0;
    if (letter === "u")
      unitCharge = clamp(toHalf(number / 10), 0.5, mostCharge);
    if (letter === "q") {
      const most = mostOfAKind * mostCharge;
      const q = clamp(toHalf(number / 10), -most, most) || 0.5;
      const pieces = Math.round(Math.abs(q) / unitCharge);
      charges.push(thing = { q, x: 0, y: 0,
                             pieces: clamp(pieces, 1, mostOfAKind) });
    }
    if (letter === "p") {
      thing = probe;
      probe.q = probeKinds[number > 0 ? 1 : number < 0 ? 2 : 0];
    }
    if (letter in corners) list = corners[letter];
    if (letter === "x" && list) list.push(thing = { x: 0, y: 0 });
    if ("xy".includes(letter) && thing) thing[letter] = number / 10000;
    if (letter === "m") unit = "μC";
    if (letter === "h") showField = false;
    if (letter === "l") edit(null, "lines", number);
  }
  charges = charges.slice(0, 2 * mostOfAKind);

  // If it was made on a larger screen, move it all together to fit here.
  const all = [...movable(), ...corners.t, ...corners.s];
  const { right, top } = edges();
  tooWide = false;
  for (const [axis, limit] of [["x", right], ["y", top]]) {
    const low = Math.min(...all.map(p => p[axis]));
    const high = Math.max(...all.map(p => p[axis])), room = limit - 0.3;
    if (low >= -limit && high <= limit) continue;
    const fits = high - low <= 2 * room;
    if (!fits) tooWide = true;
    const shift = !fits ? -(low + high) / 2 :
      high > limit ? room - high : -room - low;
    all.forEach(p => p[axis] += shift);
  }
  shapes = [];
  if (corners.t.length === 3) shapes.push(setCorners(triangle, corners.t));
  if (corners.s.length === 4) shapes.push(setCorners(square, corners.s));
  chosen = null;
  resetTurn();
  window.onresize();
}
window.onhashchange = openSetup;

$("#copy").onclick = async ({ target }) => {
  const link = $("#link");
  // Also in the address bar
  history.replaceState(null, "", "#" + setupCode());
  link.select();
  try {
    await navigator.clipboard.writeText(link.value);
    target.textContent = "Copied";
  } catch {
    // The browser doesn't let the page copy
    target.textContent = "Copy the link above";
  }
  setTimeout(() => target.textContent = "Copy link", 2000);
};

placeText();
openSetup();
draw();
// Redraw it all once the lettering arrives
document.fonts.load("20px 'Architects Daughter'").then(() => {
  backKey = "";
  draw();
});
document.fonts.load("20px KaTeX_Math", "θ").then(draw);
// Redraw it once KaTeX can show the LaTeX
window.onload = draw;
