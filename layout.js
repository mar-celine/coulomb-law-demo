const $ = (selector) => document.querySelector(selector);

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// ----- Ready-made charge configurations -----

// The height of an equilateral triangle with 2 m sides
const rootThree = Math.sqrt(3);
const triangleUp   = [
  { x: 0, y: 2 * rootThree / 3 },
  { x: -1, y: -rootThree / 3 },
  { x: 1, y: -rootThree / 3 },
];
const triangleDown = triangleUp.map(({ x, y }) => ({ x: -x, y: -y }));
// The size of the + and − charges in the bar, in nC or μC
let unitCharge = 1;
let shapes     = [];             // the shapes that are in the play area
// The plain probe and the two test charges, in nC or μC
const probeKinds = [0, +0.1, -0.1];

const presets = [        // here the charges are counted in unit charges
  { charges: [], start: { x: 0, y: 0 } },
  { charges: [{ q: +1, x: 0, y: 0 }], start: { x: 0, y: -1.2 } },
  { charges: [{ q: +1, ...triangleUp[1] }, { q: -1, ...triangleUp[2] }],
    corners: triangleUp, start: { x: 0, y: 0 } },
  { charges: [{ q: +1, ...triangleDown[2] }, { q: +1, ...triangleDown[1] }],
    corners: triangleDown, start: { x: 0, y: 0 } },
];
let chosen = presets[0];      // the last one that was used
let tooWide = false;          // did a setup from a link not fit on this screen?

// Start over with these charges, seen from straight above. The probe stays
// where it is, unless a charge would cover it. Using the same preset again
// takes the probe back to its starting place.
function usePreset(preset) {
  charges = preset.charges.map(
    ({ q, x, y }) => ({ q: q * unitCharge, x, y, pieces: 1 }));
  shapes = preset.corners ? [setCorners(triangle, preset.corners)] : [];
  if (preset === chosen || nearest(probe, charges, radius))
    Object.assign(probe, preset.start);
  chosen = preset;
  tooWide = false;
  resetTurn();
}

// ----- Shapes: each has points that charges and the probe snap onto -----

const triangle = { start: triangleUp };
const square   = { start: [
  { x: -1, y: 1 }, { x: -1, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 1 }] };
[triangle, square].forEach(asNew);

function asNew(shape) { return setCorners(shape, shape.start); }

// Work out everything about a shape from where its corners are. Its snap points
// are the corners, the middles of the sides, and the center. They are stored
// relative to the center.
function setCorners(shape, corners) {
  const average = (list) =>
    list.reduce((sum, value) => sum + value, 0) / list.length;
  const x = average(corners.map(c => c.x)), y = average(corners.map(c => c.y));
  const around  = corners.map(c => ({ x: c.x - x, y: c.y - y }));
  const next    = (i) => around[(i + 1) % around.length];
  const middles = around.map(
    (c, i) => ({ x: (c.x + next(i).x) / 2, y: (c.y + next(i).y) / 2 }));
  const xs = around.map(c => c.x), ys = around.map(c => c.y);
  return Object.assign(shape, {
    x, y, corners: around, middles,
    points: [...around, ...middles, { x: 0, y: 0 }],
    sides: around.map((c, i) => Math.hypot(next(i).x - c.x, next(i).y - c.y)),
    left: Math.min(...xs), right: Math.max(...xs),
    top: Math.max(...ys), bottom: Math.min(...ys),
  });
}

// Is the lowest part of the shape a side, instead of a corner? Then its length
// is written below it.
const hasSideBelow = (shape) =>
  shape.middles.some(middle => middle.y - shape.bottom < 0.01);

// Where some points of a shape are on the page
const placed = (shape, points) =>
  points.map(p => ({ x: shape.x + p.x, y: shape.y + p.y }));
const snapPoints = (shape) => placed(shape, shape.points);

// ----- Layout: a bar along the top, and three regions below it -----

const canvas  = $("#front"), back = $("#back");
// The canvas that is being drawn on
let ctx       = canvas.getContext("2d");
const scale   = 100;   // screen pixels per meter
const radius  = 0.2;   // drawn size of a charge, meters
const mostOfAKind = 3; // how many charges of each sign can be in play
const mostCharge  = 5; // the largest charge that can be typed in
const mostLines   = 24; // the most field lines for each nC or μC

// The bar has the presets, the charges, the three kinds of probe, and the
// shapes with the Edit button. They are in one row, or in two on a narrow
// screen. Below it are the play area, a close view of the probe under that, and
// the calculation on the right. right and top are the distances from the center
// of the play area to its edges, in meters. When it is pulled smaller on a
// phone, everything in it is drawn smaller, by the factor shrink.
let pulledTo = Infinity;       // the height that it was pulled to
let showCalculation = Math.min(innerWidth, innerHeight) >= 500;
let size = measure();
const edges = () => size;
function measure() {
  const width = canvas.clientWidth / scale;
  const height = canvas.clientHeight / scale;
  const small = Math.min(width, height) < 5;       // a phone
  const rows = width < 7 ? 2 : 1, row = small ? 0.58 : 0.7, bar = rows * row;
  // The space for each thing in the bar
  const slot = rows === 2 ? Math.min(0.55, (width - 1.1) / 6)
                          : Math.min(0.62, (width - 2.25) / 12);

  const rest = height - bar;
  // The calculation gets the rest: half on a tablet, 40% on a computer
  const left = (width < 12 ? 0.5 : 0.6) * width;
  // Each region's left, top, width and height
  let shrink = 1, play, close, calculation;
  // On a phone, the last two take turns in one place
  if (small && width < height) {
    const tallest = rest * 0.56;
    const tall = Math.max(0.3 * height, Math.min(tallest, pulledTo));
    shrink = tall / tallest;
    play   = [0, bar, width, tall];
    close  = calculation = [0, bar + tall, width, rest - tall];
  } else if (small) {
    play  = [0, bar, left, rest];
    close = calculation = [left, bar, width - left, rest];
  } else {
    const wide = showCalculation ? left : width;
    play        = [0, bar, wide, rest * 0.6];
    close       = [0, bar + rest * 0.6, wide, rest * 0.4];
    calculation = [wide, bar, width - wide, rest];
  }
  return { right: play[2] / 2 / shrink, top: play[3] / 2 / shrink, shrink,
    play, close, calculation, small, width, height, bar, rows, row, slot };
}

// The probe is always in the same place in its view, with the same room around
// it, whichever button is pressed. The buttons are on the left. Distances are
// from the view's top left corner.
function closeLayout() {
  const { close: [, , width, height], small } = edges(), left = 0.6;
  // Room for the title
  const right = width - (small ? 0.4 : 0), below = 0.3;
  return { x: (left + right) / 2, y: (height - below) / 2,
    room: Math.min(right - left, height - below) / 2 - 0.22 };
}

// Put the text and buttons that belong to each region in place.
function placeText() {
  const { play, close, calculation, small, rows, row } = edges();
  const put = (id, [left, top, width, height]) => {
    const style = $(id).style;
    style.left  = left * scale + "px";
    style.top   = top * scale + "px";
    style.width = width * scale + "px";
    if (height) style.height = height * scale + "px";
  };
  put("#hint", [play[0], play[1] + play[3] - 0.43, play[2]]);
  put("#probeTitle", [close[0], close[1] + close[3] - 0.33, close[2]]);
  // Four square buttons
  const side = Math.min(0.44, (close[3] - 0.34) / 4);
  put("#probeTabs", [close[0] + 0.1, close[1] + 0.1, side]);
  $("#probeTabs").style.setProperty("--side", side * scale + "px");
  put("#calculation", calculation);
  put("#pull", [size.width / 2 - 0.4, calculation[1] - 0.1, 0.8, 0.22]);
  $("#pull").hidden = !small || play[2] < size.width;
  // The menu is beside the other button, or below it
  const oneRow = rows === 1;
  put("#view",  [size.width - (oneRow ? 1.4 : 0.85), 0.05, 0.8, row - 0.1]);
  const menuTop = oneRow ? 0.05 : row + 0.05;
  put("#menu",  [size.width - 0.55, menuTop, 0.5, row - 0.1]);
  put("#panel", small ? calculation
                      : [size.width - 3.65, size.bar + 0.05, 3.6]);
  if (!small) $("#panel").style.height = "auto";
  $("#calculation").hidden = !showCalculation;
  $("#probeTitle").hidden = $("#probeTabs").hidden = small && showCalculation;
  const button = $("#toggle");
  button.style.top = calculation[1] * scale + 5 + "px";
  button.textContent = !showCalculation ? "Calculation"
                     : small ? "Probe" : "Hide";
  // Leave room for it
  $("#heading").style.paddingRight = button.offsetWidth + "px";
  fitTabs();
}

// The place in the bar for the nth thing in one of its groups, both counted
// from 0. There are small spaces between the groups. With two rows, the last
// two groups are in the second. The groups are the presets, the charges, the
// kinds of probe, and the shapes with Edit.
const groups = [presets.length, 2, 3, 3];
function barSpot(group, n) {
  const { play, bar, rows, row, slot } = edges();
  // The first group in this row
  const first = rows === 2 && group > 1 ? 2 : 0, gap = rows === 2 ? 0.1 : 0.2;
  const before = groups.slice(first, group)
    .reduce((sum, count) => sum + count, 0);
  const spaces = (group - first) * gap;
  return { x: -play[2] / 2 + 0.08 + (before + n + 0.5) * slot + spaces,
           y: play[3] / 2 + bar - (first ? 1.5 : 0.5) * row };
}

const presetBoxes = () =>
  presets.map((preset, i) => ({ preset, ...barSpot(0, i) }));
const probeBoxes  = () => probeKinds.map((q, i) => ({ q, ...barSpot(2, i) }));
const shapeBoxes  = () =>
  [triangle, square].map((shape, i) => ({ shape, ...barSpot(3, i) }));

function inPlay({ x, y }) {
  const { right, top } = edges();
  return Math.abs(x) <= right && Math.abs(y) <= top;
}

// The bar has one + and one − charge to drag from. Each disappears once enough
// of its kind are in play.
function kitCharges() {
  const inUse = (sign) => charges.filter(c => c.q * sign > 0 && inPlay(c))
    .reduce((sum, c) => sum + c.pieces, 0);
  return [+1, -1]
    .map((sign, i) => ({ q: sign * unitCharge, pieces: 1, ...barSpot(1, i) }))
    .filter(({ q }) => inUse(Math.sign(q)) < mostOfAKind);
}

// ----- Two views: vectors on the page, or field lines around it in space -----

let showLines = false;
// The field and the force can be hidden in all regions, to predict them first
let showField = true;
// How the page is turned, in radians. With tilt = 0 you look straight at it.
let turn, tilt;
// A tilted page is drawn a little smaller
const zoom = () => 1 - 0.2 * Math.sin(Math.abs(tilt));

function resetTurn() { turn = tilt = 0; }
resetTurn();

// From your eye to the page, meters
const eye = () => 3 * Math.hypot(edges().right, edges().top);

// Where a point in space appears on the screen, how large things look there,
// and how much closer to you it is than the center of the page
function onScreen({ x, y, z = 0 }) {
  if (!showLines) return { x, y, size: 1, closer: 0 };
  const across = x * Math.cos(turn) - y * Math.sin(turn);
  const back   = x * Math.sin(turn) + y * Math.cos(turn);
  const closer = z * Math.cos(tilt) - back * Math.sin(tilt);
  const size   = zoom() * eye() / (eye() - closer);
  return { x: size * across,
    y: size * (back * Math.cos(tilt) + z * Math.sin(tilt)), size, closer };
}

// The opposite: the point on the page that appears at this place on the screen
function onPage({ x, y }) {
  if (!showLines) return { x, y };
  const slope  = Math.max(0.1,
    Math.cos(tilt) - y / zoom() / eye() * Math.sin(tilt));
  const back   = y / zoom() / slope;
  const across = x / zoom() * (1 + back * Math.sin(tilt) / eye());
  return { x: across * Math.cos(turn) + back * Math.sin(turn),
    y: back * Math.cos(turn) - across * Math.sin(turn) };
}
